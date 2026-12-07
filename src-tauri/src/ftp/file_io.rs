//! Moving file contents and managing files over one control connection.

use std::io::SeekFrom;
use std::path::Path;
use std::time::{Duration, Instant};

use suppaftp::FtpError;
use tokio::fs::{File, OpenOptions};
use tokio::io::{AsyncRead, AsyncReadExt, AsyncSeekExt, AsyncWrite, AsyncWriteExt};
use tokio::sync::watch;

use super::session::{is_unsupported, map_ftp_error, FtpClient};
use super::validate::validate_command_argument;
use crate::error::AppError;

const CHUNK_SIZE: usize = 64 * 1024;

/// What the owner of a transfer wants it to do.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Signal {
    Run,
    Pause,
    Cancel,
}

#[derive(Debug, PartialEq, Eq)]
pub enum Finished {
    Completed {
        bytes: u64,
    },
    /// Stopped on request. The connection is no longer usable.
    Interrupted(Signal),
}

pub(super) fn local_error(path: &Path, error: &std::io::Error) -> AppError {
    AppError::Local {
        path: path.display().to_string(),
        reason: error.to_string(),
    }
}

pub(super) fn network_error(error: &std::io::Error) -> AppError {
    AppError::Network(format!("The transfer was interrupted: {error}"))
}

fn argument(path: &str) -> Result<&str, AppError> {
    validate_command_argument(path)
        .map_err(|_| AppError::InvalidInput("That file name is not allowed.".into()))
}

/// Applies the latest request, treating a dropped sender as a cancel.
pub(super) fn requested(signal: &mut watch::Receiver<Signal>) -> Signal {
    if signal.has_changed().is_err() {
        return Signal::Cancel;
    }
    *signal.borrow_and_update()
}

/// Sleeps long enough that `moved` bytes since `started` do not exceed `limit` bytes per second.
pub(super) async fn pace(limit: u64, started: Instant, moved: u64) {
    if limit == 0 {
        return;
    }
    let due = Duration::from_secs_f64(moved as f64 / limit as f64);
    if let Some(wait) = due.checked_sub(started.elapsed()) {
        tokio::time::sleep(wait).await;
    }
}

impl FtpClient {
    /// Size of a remote file, or None when the server has no such file.
    ///
    /// Some servers do not implement `SIZE` and answer 500 or 502. For those
    /// the size comes from a listing of the folder instead.
    pub async fn file_size(&mut self, path: &str) -> Result<Option<u64>, AppError> {
        let path = argument(path)?;
        if self.use_size {
            match self.stream.size(path).await {
                Ok(size) => return Ok(Some(size as u64)),
                Err(error) if is_unsupported(&error) => self.use_size = false,
                Err(error) => {
                    return match super::session::reply_code(&error) {
                        Some(550) => Ok(None),
                        _ => Err(map_ftp_error(error)),
                    };
                }
            }
        }
        self.size_from_listing(path).await
    }

    async fn size_from_listing(&mut self, path: &str) -> Result<Option<u64>, AppError> {
        let (folder, name) = match path.rsplit_once('/') {
            Some(("", name)) => ("/", name),
            Some((folder, name)) => (folder, name),
            None => (".", path),
        };
        let listing = match self.list_path(Some(folder)).await {
            Ok(listing) => listing,
            // A folder that is not there holds no such file.
            Err(AppError::ServerReply(reply)) if reply.starts_with("550") => return Ok(None),
            Err(error) => return Err(error),
        };
        Ok(listing
            .entries
            .iter()
            .find(|entry| entry.name == name && !entry.is_directory)
            .and_then(|entry| entry.size))
    }

    pub async fn make_directory(&mut self, path: &str) -> Result<(), AppError> {
        self.stream
            .mkdir(argument(path)?)
            .await
            .map_err(map_ftp_error)
    }

    pub async fn remove_directory(&mut self, path: &str) -> Result<(), AppError> {
        self.stream
            .rmdir(argument(path)?)
            .await
            .map_err(map_ftp_error)
    }

    pub async fn rename(&mut self, from: &str, to: &str) -> Result<(), AppError> {
        self.stream
            .rename(argument(from)?, argument(to)?)
            .await
            .map_err(map_ftp_error)
    }

    /// Sets Unix permissions with `SITE CHMOD`, which most servers offer
    /// although it is not part of the FTP standard.
    pub async fn change_mode(&mut self, path: &str, mode: u16) -> Result<(), AppError> {
        if mode > 0o777 {
            return Err(AppError::InvalidInput(
                "Permissions are three octal digits, from 000 to 777.".into(),
            ));
        }
        let command = format!("SITE CHMOD {mode:03o} {}", argument(path)?);
        self.stream
            .custom_command(command, &[suppaftp::Status::CommandOk])
            .await
            .map(|_| ())
            .map_err(map_ftp_error)
    }

    pub async fn remove_file(&mut self, path: &str) -> Result<(), AppError> {
        self.stream.rm(argument(path)?).await.map_err(map_ftp_error)
    }

    /// Sends `REST` unless the transfer starts at the beginning. Servers
    /// without it answer 500, and there is nothing to restart at 0.
    async fn restart_at(&mut self, offset: u64) -> Result<(), FtpError> {
        if offset == 0 {
            return Ok(());
        }
        self.stream
            .resume_transfer(usize::try_from(offset).unwrap_or(0))
            .await
    }

    /// Downloads `remote` into `part`, continuing at `resume_from` when the
    /// server allows it and starting over when it refuses `REST`.
    pub async fn download(
        &mut self,
        remote: &str,
        part: &Path,
        resume_from: u64,
        signal: &mut watch::Receiver<Signal>,
        progress: &mut (impl FnMut(u64) + Send),
    ) -> Result<Finished, AppError> {
        let remote = argument(remote)?;
        let mut offset = resume_from;
        let mut stream = loop {
            let started = match self.restart_at(offset).await {
                Ok(()) => self.stream.retr_as_stream(remote).await,
                Err(error) => Err(error),
            };
            match started {
                Ok(stream) => break stream,
                Err(error) if is_unsupported(&error) && self.fall_back_to_passive() => {}
                Err(error) if offset > 0 && is_unsupported(&error) => offset = 0,
                Err(error) => return Err(map_ftp_error(error)),
            }
        };

        let finished =
            receive(&mut stream, part, offset, self.rate_limit, signal, progress).await?;
        if matches!(finished, Finished::Completed { .. }) {
            stream.finish().await.map_err(map_ftp_error)?;
        }
        Ok(finished)
    }

    /// Uploads `local` to `remote`, continuing at `resume_from` when the
    /// server allows it and starting over when it refuses `REST`.
    pub async fn upload(
        &mut self,
        local: &Path,
        remote: &str,
        resume_from: u64,
        signal: &mut watch::Receiver<Signal>,
        progress: &mut (impl FnMut(u64) + Send),
    ) -> Result<Finished, AppError> {
        let remote = argument(remote)?;
        let total = tokio::fs::metadata(local)
            .await
            .map_err(|error| local_error(local, &error))?
            .len();
        let mut offset = if resume_from <= total { resume_from } else { 0 };

        let mut stream = loop {
            let started = match self.restart_at(offset).await {
                Ok(()) => self.stream.put_with_stream(remote).await,
                Err(error) => Err(error),
            };
            match started {
                Ok(stream) => break stream,
                Err(error) if is_unsupported(&error) && self.fall_back_to_passive() => {}
                Err(error) if offset > 0 && is_unsupported(&error) => offset = 0,
                Err(error) => return Err(map_ftp_error(error)),
            }
        };
        let finished = send(
            &mut stream,
            local,
            offset,
            self.rate_limit,
            signal,
            progress,
        )
        .await?;
        if matches!(finished, Finished::Completed { .. }) {
            stream.finish().await.map_err(map_ftp_error)?;
        }
        Ok(finished)
    }
}

/// Writes what `stream` delivers into `part`, starting at `offset`.
pub(super) async fn receive(
    stream: &mut (impl AsyncRead + Unpin),
    part: &Path,
    mut offset: u64,
    rate_limit: u64,
    signal: &mut watch::Receiver<Signal>,
    progress: &mut (impl FnMut(u64) + Send),
) -> Result<Finished, AppError> {
    let mut file = OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(offset == 0)
        .open(part)
        .await
        .map_err(|error| local_error(part, &error))?;
    file.set_len(offset)
        .await
        .map_err(|error| local_error(part, &error))?;
    file.seek(SeekFrom::Start(offset))
        .await
        .map_err(|error| local_error(part, &error))?;

    progress(offset);
    let (started, first) = (Instant::now(), offset);
    let mut buffer = vec![0_u8; CHUNK_SIZE];
    loop {
        let stop = requested(signal);
        if stop != Signal::Run {
            file.flush()
                .await
                .map_err(|error| local_error(part, &error))?;
            return Ok(Finished::Interrupted(stop));
        }
        let read = tokio::select! {
            read = stream.read(&mut buffer) => read.map_err(|error| network_error(&error))?,
            _ = signal.changed() => continue,
        };
        if read == 0 {
            break;
        }
        file.write_all(&buffer[..read])
            .await
            .map_err(|error| local_error(part, &error))?;
        offset += read as u64;
        progress(offset);
        pace(rate_limit, started, offset - first).await;
    }
    file.flush()
        .await
        .map_err(|error| local_error(part, &error))?;
    Ok(Finished::Completed { bytes: offset })
}

/// Copies `local`, from `offset` on, into `stream`.
pub(super) async fn send(
    stream: &mut (impl AsyncWrite + Unpin),
    local: &Path,
    mut offset: u64,
    rate_limit: u64,
    signal: &mut watch::Receiver<Signal>,
    progress: &mut (impl FnMut(u64) + Send),
) -> Result<Finished, AppError> {
    let mut file = File::open(local)
        .await
        .map_err(|error| local_error(local, &error))?;
    file.seek(SeekFrom::Start(offset))
        .await
        .map_err(|error| local_error(local, &error))?;
    progress(offset);
    let (started, first) = (Instant::now(), offset);
    let mut buffer = vec![0_u8; CHUNK_SIZE];
    loop {
        let stop = requested(signal);
        if stop != Signal::Run {
            return Ok(Finished::Interrupted(stop));
        }
        let read = file
            .read(&mut buffer)
            .await
            .map_err(|error| local_error(local, &error))?;
        if read == 0 {
            break;
        }
        let write = stream.write_all(&buffer[..read]);
        tokio::pin!(write);
        loop {
            tokio::select! {
                written = &mut write => {
                    written.map_err(|error| network_error(&error))?;
                    break;
                }
                _ = signal.changed() => {
                    let stop = requested(signal);
                    if stop != Signal::Run {
                        return Ok(Finished::Interrupted(stop));
                    }
                }
            }
        }
        offset += read as u64;
        progress(offset);
        pace(rate_limit, started, offset - first).await;
    }
    Ok(Finished::Completed { bytes: offset })
}

/// A reply line from the server, as shown in the console.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Reply {
    pub code: u32,
    pub text: String,
}

impl FtpClient {
    /// Sends one command exactly as given and returns whatever the server
    /// answers, including error replies.
    pub async fn send_raw(&mut self, command: &str) -> Result<Reply, AppError> {
        let command = argument(command)?;
        let response = match self.stream.custom_command(command, &[]).await {
            Ok(response) => response,
            // An empty list of expected codes makes every reply "unexpected",
            // which is how a reply we do not know in advance arrives.
            Err(suppaftp::FtpError::UnexpectedResponse(response)) => response,
            Err(error) => return Err(map_ftp_error(error)),
        };
        Ok(Reply {
            code: response.status.code(),
            text: super::session::strip_reply_code(
                &super::validate::sanitize_display(&String::from_utf8_lossy(&response.body)),
                response.status.code(),
            )
            .to_string(),
        })
    }
}
