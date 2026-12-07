//! SFTP, which runs over an SSH connection. It offers the same operations as
//! the FTP client, so the rest of the app does not care which one it talks to.

use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use russh::client::{self, Handle};
use russh::keys::{self, HashAlg, PrivateKeyWithHashAlg, PublicKeyOrCertificate};
use russh_sftp::client::SftpSession;
use russh_sftp::protocol::{FileAttributes, OpenFlags, StatusCode};
use tokio::fs::OpenOptions;
use tokio::io::{AsyncSeekExt, AsyncWriteExt};
use tokio::sync::watch;
use tokio::time::timeout;

use super::file_io::{local_error, receive, send, Finished, Signal};
use super::proxy;
use super::session::{ConnectParams, Directory};
use super::tls::{fingerprint_sha256, CertificateInfo};
use super::validate::{sanitize_display, validate_entry_name};
use crate::entry::{FileEntry, Listing};
use crate::error::AppError;

const CONNECT_TIMEOUT: Duration = Duration::from_secs(20);
const KEEPALIVE: Duration = Duration::from_secs(30);

/// What the host key check saw, for asking the user about it.
#[derive(Clone)]
struct SeenKey {
    algorithm: String,
    fingerprint: String,
}

struct HostKey {
    pinned: Option<String>,
    seen: Arc<Mutex<Option<SeenKey>>>,
}

impl client::Handler for HostKey {
    type Error = russh::Error;

    async fn check_server_key(
        &mut self,
        key: &PublicKeyOrCertificate,
    ) -> Result<bool, Self::Error> {
        // Host certificates are not supported, so they are never trusted.
        let PublicKeyOrCertificate::PublicKey { key, .. } = key else {
            return Ok(false);
        };
        let Ok(bytes) = key.to_bytes() else {
            return Ok(false);
        };
        let fingerprint = fingerprint_sha256(&bytes);
        let trusted = self
            .pinned
            .as_ref()
            .is_some_and(|pinned| pinned.eq_ignore_ascii_case(&fingerprint));
        if !trusted {
            if let Ok(mut slot) = self.seen.lock() {
                *slot = Some(SeenKey {
                    algorithm: key.algorithm().to_string(),
                    fingerprint,
                });
            }
        }
        Ok(trusted)
    }
}

pub struct SftpClient {
    handle: Handle<HostKey>,
    sftp: SftpSession,
    cwd: String,
    rate_limit: u64,
}

fn failure(error: impl std::fmt::Display) -> AppError {
    AppError::Network(sanitize_display(&error.to_string()))
}

/// Maps an SFTP error to the reply style the rest of the app already reads.
fn map_sftp_error(error: russh_sftp::client::error::Error) -> AppError {
    use russh_sftp::client::error::Error;
    match error {
        Error::Status(status) => match status.status_code {
            StatusCode::NoSuchFile => AppError::ServerReply("550 No such file or folder".into()),
            StatusCode::PermissionDenied => AppError::ServerReply("550 Permission denied".into()),
            StatusCode::ConnectionLost | StatusCode::NoConnection => {
                AppError::Network("The connection was lost.".into())
            }
            _ => AppError::ServerReply(format!("550 {}", sanitize_display(&status.error_message))),
        },
        other => failure(other),
    }
}

fn not_found(error: &russh_sftp::client::error::Error) -> bool {
    matches!(
        error,
        russh_sftp::client::error::Error::Status(status) if status.status_code == StatusCode::NoSuchFile
    )
}

/// Joins and tidies a path: `.` and `..` are resolved and slashes collapsed.
fn resolve(cwd: &str, path: &str) -> String {
    let joined = if path.starts_with('/') {
        path.to_string()
    } else {
        format!("{cwd}/{path}")
    };
    let mut parts: Vec<&str> = Vec::new();
    for part in joined.split('/') {
        match part {
            "" | "." => {}
            ".." => {
                parts.pop();
            }
            other => parts.push(other),
        }
    }
    format!("/{}", parts.join("/"))
}

fn check_path(path: &str) -> Result<&str, AppError> {
    if path.chars().any(char::is_control) {
        return Err(AppError::InvalidInput(
            "That file name is not allowed.".into(),
        ));
    }
    Ok(path)
}

impl SftpClient {
    pub async fn connect(params: &ConnectParams) -> Result<Self, AppError> {
        let seen = Arc::new(Mutex::new(None));
        let attempt = async {
            let stream = proxy::connect(params.proxy.as_ref(), &params.host, params.port).await?;
            let config = client::Config {
                inactivity_timeout: None,
                keepalive_interval: Some(KEEPALIVE),
                ..client::Config::default()
            };
            let handler = HostKey {
                pinned: params.pinned_fingerprint.clone(),
                seen: Arc::clone(&seen),
            };
            client::connect_stream(Arc::new(config), stream, handler)
                .await
                .map_err(failure)
        };
        let outcome =
            timeout(CONNECT_TIMEOUT, attempt)
                .await
                .map_err(|_| AppError::Unreachable {
                    host: params.host.clone(),
                    port: params.port,
                })?;
        let mut handle = match outcome {
            Ok(handle) => handle,
            Err(error) => {
                let recorded = seen.lock().ok().and_then(|slot| slot.clone());
                return Err(match recorded {
                    Some(key) => untrusted(params, &key),
                    None => error,
                });
            }
        };

        let authenticated = if params.key_path.is_empty() {
            handle
                .authenticate_password(params.user.as_str(), params.password.as_str())
                .await
        } else {
            let passphrase = (!params.password.is_empty()).then_some(params.password.as_str());
            let key = keys::load_secret_key(&params.key_path, passphrase).map_err(|error| {
                AppError::InvalidInput(format!(
                    "Could not read the key file. Check the path and the passphrase. ({error})"
                ))
            })?;
            let hash = handle
                .best_supported_rsa_hash()
                .await
                .ok()
                .flatten()
                .flatten()
                .or(Some(HashAlg::Sha256));
            handle
                .authenticate_publickey(
                    params.user.as_str(),
                    PrivateKeyWithHashAlg::new(Arc::new(key), hash),
                )
                .await
        }
        .map_err(failure)?;
        if !authenticated.success() {
            return Err(AppError::LoginFailed);
        }

        let channel = handle.channel_open_session().await.map_err(failure)?;
        channel
            .request_subsystem(true, "sftp")
            .await
            .map_err(failure)?;
        let sftp = SftpSession::new(channel.into_stream())
            .await
            .map_err(map_sftp_error)?;
        let home = sftp.canonicalize(".").await.map_err(map_sftp_error)?;
        let mut client = Self {
            handle,
            sftp,
            cwd: resolve("/", &home),
            rate_limit: 0,
        };
        if !params.start_folder.trim().is_empty() {
            // A missing start folder is not fatal; the home folder is used.
            let _ = client.change_directory(&params.start_folder).await;
        }
        Ok(client)
    }

    pub fn set_rate_limit(&mut self, bytes_per_second: u64) {
        self.rate_limit = bytes_per_second;
    }

    pub async fn change_directory(&mut self, path: &str) -> Result<(), AppError> {
        let target = resolve(&self.cwd, check_path(path)?);
        let metadata = self.sftp.metadata(&target).await.map_err(map_sftp_error)?;
        if !metadata.file_type().is_dir() {
            return Err(AppError::ServerReply("550 Not a folder".into()));
        }
        self.cwd = target;
        Ok(())
    }

    pub fn working_directory(&self) -> String {
        self.cwd.clone()
    }

    pub async fn list_directory(&mut self, path: Option<&str>) -> Result<Directory, AppError> {
        if let Some(path) = path {
            self.change_directory(path).await?;
        }
        let listing = self.list_path(None).await?;
        Ok(Directory {
            path: self.cwd.clone(),
            listing,
        })
    }

    pub async fn list_path(&mut self, path: Option<&str>) -> Result<Listing, AppError> {
        let folder = match path {
            Some(path) => resolve(&self.cwd, check_path(path)?),
            None => self.cwd.clone(),
        };
        let mut listing = Listing::default();
        let items = self.sftp.read_dir(&folder).await.map_err(map_sftp_error)?;
        for item in items {
            let raw = item.file_name();
            let name = raw.as_str();
            if name == "." || name == ".." {
                continue;
            }
            if validate_entry_name(name).is_err() {
                listing.skipped += 1;
                continue;
            }
            let mut metadata = item.metadata();
            // A link is shown as what it points at, so a linked folder can be opened.
            if item.file_type().is_symlink() {
                if let Ok(target) = self.sftp.metadata(format!("{folder}/{name}")).await {
                    metadata = target;
                }
            }
            let is_directory = metadata.file_type().is_dir();
            listing.entries.push(FileEntry {
                name: name.to_string(),
                is_directory,
                size: (!is_directory).then_some(metadata.size).flatten(),
                modified_ms: metadata.mtime.map(|seconds| i64::from(seconds) * 1000),
            });
        }
        Ok(listing)
    }

    pub async fn ping(&mut self) -> Result<Duration, AppError> {
        let started = Instant::now();
        self.sftp.canonicalize(".").await.map_err(map_sftp_error)?;
        Ok(started.elapsed())
    }

    pub async fn disconnect(&mut self) {
        let _ = self.sftp.close().await;
        let _ = self
            .handle
            .disconnect(russh::Disconnect::ByApplication, "", "en")
            .await;
    }

    fn path(&self, path: &str) -> Result<String, AppError> {
        Ok(resolve(&self.cwd, check_path(path)?))
    }

    pub async fn file_size(&mut self, path: &str) -> Result<Option<u64>, AppError> {
        match self.sftp.metadata(self.path(path)?).await {
            Ok(metadata) => Ok(metadata.size),
            Err(error) if not_found(&error) => Ok(None),
            Err(error) => Err(map_sftp_error(error)),
        }
    }

    pub async fn make_directory(&mut self, path: &str) -> Result<(), AppError> {
        let target = self.path(path)?;
        self.sftp.create_dir(target).await.map_err(map_sftp_error)
    }

    pub async fn remove_directory(&mut self, path: &str) -> Result<(), AppError> {
        let target = self.path(path)?;
        self.sftp.remove_dir(target).await.map_err(map_sftp_error)
    }

    pub async fn remove_file(&mut self, path: &str) -> Result<(), AppError> {
        let target = self.path(path)?;
        self.sftp.remove_file(target).await.map_err(map_sftp_error)
    }

    pub async fn rename(&mut self, from: &str, to: &str) -> Result<(), AppError> {
        let (from, to) = (self.path(from)?, self.path(to)?);
        self.sftp.rename(from, to).await.map_err(map_sftp_error)
    }

    pub async fn change_mode(&mut self, path: &str, mode: u16) -> Result<(), AppError> {
        if mode > 0o777 {
            return Err(AppError::InvalidInput(
                "Permissions are three octal digits, from 000 to 777.".into(),
            ));
        }
        let mut attributes = FileAttributes::empty();
        attributes.permissions = Some(u32::from(mode));
        let target = self.path(path)?;
        self.sftp
            .set_metadata(target, attributes)
            .await
            .map_err(map_sftp_error)
    }

    /// Downloads `remote` into `part`, continuing at `resume_from` when the
    /// partial file is not longer than the remote one.
    pub async fn download(
        &mut self,
        remote: &str,
        part: &Path,
        resume_from: u64,
        signal: &mut watch::Receiver<Signal>,
        progress: &mut (impl FnMut(u64) + Send),
    ) -> Result<Finished, AppError> {
        let target = self.path(remote)?;
        let total = self.file_size(remote).await?.unwrap_or(0);
        let offset = if resume_from <= total { resume_from } else { 0 };
        let mut file = self
            .sftp
            .open_with_flags(target, OpenFlags::READ)
            .await
            .map_err(map_sftp_error)?;
        file.seek(std::io::SeekFrom::Start(offset))
            .await
            .map_err(failure)?;
        // Make the local file match the offset, as the FTP client does.
        let local = OpenOptions::new()
            .write(true)
            .create(true)
            .truncate(offset == 0)
            .open(part)
            .await
            .map_err(|error| local_error(part, &error))?;
        local
            .set_len(offset)
            .await
            .map_err(|error| local_error(part, &error))?;
        drop(local);
        let finished = receive(&mut file, part, offset, self.rate_limit, signal, progress).await?;
        let _ = file.shutdown().await;
        Ok(finished)
    }

    /// Uploads `local` to `remote`, continuing at `resume_from` when the
    /// remote file is not longer than the local one.
    pub async fn upload(
        &mut self,
        local: &Path,
        remote: &str,
        resume_from: u64,
        signal: &mut watch::Receiver<Signal>,
        progress: &mut (impl FnMut(u64) + Send),
    ) -> Result<Finished, AppError> {
        let target = self.path(remote)?;
        let total = tokio::fs::metadata(local)
            .await
            .map_err(|error| local_error(local, &error))?
            .len();
        let offset = if resume_from <= total { resume_from } else { 0 };
        let mut flags = OpenFlags::CREATE | OpenFlags::WRITE;
        if offset == 0 {
            flags |= OpenFlags::TRUNCATE;
        }
        let mut file = self
            .sftp
            .open_with_flags(target, flags)
            .await
            .map_err(map_sftp_error)?;
        file.seek(std::io::SeekFrom::Start(offset))
            .await
            .map_err(failure)?;
        let finished = send(&mut file, local, offset, self.rate_limit, signal, progress).await?;
        file.shutdown().await.map_err(failure)?;
        Ok(finished)
    }
}

fn untrusted(params: &ConnectParams, key: &SeenKey) -> AppError {
    AppError::UntrustedCertificate(Box::new(CertificateInfo {
        host: params.host.clone(),
        port: params.port,
        subject: format!("SSH host key ({})", key.algorithm),
        issuer: "The server itself".into(),
        expires_at: 0,
        fingerprint_sha256: key.fingerprint.clone(),
        reason: if params.pinned_fingerprint.is_some() {
            "The host key is not the one you trusted before. Someone may be intercepting the connection."
                .into()
        } else {
            "This server's host key is not trusted yet.".into()
        },
    }))
}

#[cfg(test)]
mod tests {
    use super::resolve;

    #[test]
    fn resolves_relative_paths_and_dots() {
        assert_eq!(resolve("/home/demo", "docs"), "/home/demo/docs");
        assert_eq!(resolve("/home/demo", "../other/./x"), "/home/other/x");
        assert_eq!(resolve("/home/demo", "/abs//path/"), "/abs/path");
        assert_eq!(resolve("/", ".."), "/");
    }
}
