use std::sync::Arc;
use std::time::{Duration, Instant};

use serde::Serialize;
use suppaftp::tokio::{AsyncRustlsConnector, AsyncRustlsFtpStream};
use suppaftp::types::FileType;
use suppaftp::{FtpError, Mode};
use tokio::net::lookup_host;
use tokio::time::timeout;

use super::file_io::{Finished, Reply, Signal};
use super::listing::{parse_listing, ListFormat};
use super::tls::{client_config, RejectedCertificate, TlsTarget};
use super::validate::{sanitize_display, validate_command_argument};
use crate::entry::Listing;
use crate::error::AppError;
use crate::servers::model::Encryption;

const CONNECT_TIMEOUT: Duration = Duration::from_secs(15);
const MAX_REPLY_LENGTH: usize = 200;

/// Reply codes a server uses to say it does not know a command. They are the
/// only failures that make us try an older alternative such as PASV or LIST.
const UNSUPPORTED_COMMAND_CODES: [u32; 4] = [500, 501, 502, 522];

#[derive(Clone)]
pub struct ConnectParams {
    /// The saved server these parameters belong to.
    pub server_id: String,
    /// A private key file for SFTP, used instead of the password when set.
    pub key_path: String,
    /// Only SFTP goes through it. FTP data connections cannot.
    pub proxy: Option<super::proxy::Proxy>,
    pub host: String,
    pub port: u16,
    pub user: String,
    pub password: String,
    pub encryption: Encryption,
    pub pinned_fingerprint: Option<String>,
    pub start_folder: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Directory {
    pub path: String,
    pub listing: Listing,
}

pub struct FtpClient {
    pub(super) stream: AsyncRustlsFtpStream,
    mode: Mode,
    use_mlsd: bool,
    /// False once the server has said it does not know `SIZE`.
    pub(super) use_size: bool,
    welcome: Option<String>,
    /// Bytes per second this connection may use, 0 for no limit.
    pub(super) rate_limit: u64,
}

/// Drops the status code a reply body repeats at its start, so it can be
/// shown once with the code in front.
pub(super) fn strip_reply_code(text: &str, code: u32) -> &str {
    let trimmed = text.trim();
    let digits = code.to_string();
    match trimmed.strip_prefix(&digits) {
        Some(rest) if rest.is_empty() || rest.starts_with([' ', '-']) => {
            rest.trim_start_matches([' ', '-']).trim()
        }
        _ => trimmed,
    }
}

fn reply_text(response: &suppaftp::types::Response) -> String {
    let body = String::from_utf8_lossy(&response.body);
    let cleaned: String = sanitize_display(&body)
        .chars()
        .take(MAX_REPLY_LENGTH)
        .collect();
    let code = response.status.code();
    format!("{code} {}", strip_reply_code(&cleaned, code))
}

pub(super) fn reply_code(error: &FtpError) -> Option<u32> {
    match error {
        FtpError::UnexpectedResponse(response) => Some(response.status.code()),
        _ => None,
    }
}

/// Some servers refuse extra logins with 530 and a message about connections.
fn mentions_connection_limit(error: &FtpError) -> bool {
    matches!(error, FtpError::UnexpectedResponse(response)
        if String::from_utf8_lossy(&response.body).to_ascii_lowercase().contains("too many"))
}

pub(super) fn is_unsupported(error: &FtpError) -> bool {
    reply_code(error).is_some_and(|code| UNSUPPORTED_COMMAND_CODES.contains(&code))
}

/// Turns a library error into a message for the user.
pub fn map_ftp_error(error: FtpError) -> AppError {
    match error {
        FtpError::UnexpectedResponse(response) => AppError::ServerReply(reply_text(&response)),
        FtpError::ConnectionError(io) => AppError::Network(sanitize_display(&io.to_string())),
        FtpError::SecureError(message) => AppError::Tls(sanitize_display(&message)),
        FtpError::BadResponse => AppError::Network("The server sent an invalid reply.".into()),
        other => AppError::Network(sanitize_display(&other.to_string())),
    }
}

async fn open_control_connection(host: &str, port: u16) -> Result<AsyncRustlsFtpStream, AppError> {
    let unreachable = || AppError::Unreachable {
        host: host.to_string(),
        port,
    };
    let address = lookup_host((host, port))
        .await
        .map_err(|_| unreachable())?
        .next()
        .ok_or_else(unreachable)?;
    match timeout(
        CONNECT_TIMEOUT,
        AsyncRustlsFtpStream::connect_timeout(address, CONNECT_TIMEOUT),
    )
    .await
    {
        Ok(Ok(stream)) => Ok(stream),
        Ok(Err(FtpError::ConnectionError(_))) | Err(_) => Err(unreachable()),
        Ok(Err(other)) => Err(map_ftp_error(other)),
    }
}

async fn secure(
    stream: AsyncRustlsFtpStream,
    params: &ConnectParams,
) -> Result<AsyncRustlsFtpStream, AppError> {
    let rejected = RejectedCertificate::default();
    let config = client_config(
        TlsTarget {
            host: &params.host,
            port: params.port,
            pinned_fingerprint: params.pinned_fingerprint.clone(),
        },
        Arc::clone(&rejected),
    )?;
    let connector = AsyncRustlsConnector::from(tokio_rustls::TlsConnector::from(config));
    match stream.into_secure(connector, &params.host).await {
        Ok(secured) => Ok(secured),
        Err(error) => {
            let recorded = rejected.lock().ok().and_then(|slot| slot.clone());
            if let Some(info) = recorded {
                return Err(AppError::UntrustedCertificate(Box::new(info)));
            }
            if reply_code(&error).is_some() {
                return Err(AppError::EncryptionUnsupported);
            }
            Err(map_ftp_error(error))
        }
    }
}

impl FtpClient {
    pub async fn connect(params: ConnectParams) -> Result<Self, AppError> {
        let mut stream = open_control_connection(&params.host, params.port).await?;
        if params.encryption == Encryption::Ftps {
            stream = secure(stream, &params).await?;
        }
        stream.set_mode(Mode::ExtendedPassive);
        // Some servers behind NAT advertise a private address in PASV replies.
        // Using the control connection's address also stops a hostile server
        // from steering our data connection to another host.
        stream.set_passive_nat_workaround(true);

        stream
            .login(params.user.as_str(), params.password.as_str())
            .await
            .map_err(|error| match reply_code(&error) {
                Some(530 | 331 | 332) if !mentions_connection_limit(&error) => {
                    AppError::LoginFailed
                }
                _ => map_ftp_error(error),
            })?;
        stream
            .transfer_type(FileType::Binary)
            .await
            .map_err(map_ftp_error)?;

        let use_mlsd = stream
            .feat()
            .await
            .map(|features| features.contains_key("MLST"))
            .unwrap_or(false);

        let welcome = stream.get_welcome_msg().map(|text| {
            sanitize_display(text)
                .chars()
                .take(MAX_REPLY_LENGTH)
                .collect()
        });
        let mut session = Self {
            stream,
            mode: Mode::ExtendedPassive,
            use_mlsd,
            use_size: true,
            welcome,
            rate_limit: 0,
        };
        if !params.start_folder.trim().is_empty() {
            // A missing start folder is not fatal; the home folder is used.
            let _ = session.change_directory(&params.start_folder).await;
        }
        Ok(session)
    }

    pub fn set_rate_limit(&mut self, bytes_per_second: u64) {
        self.rate_limit = bytes_per_second;
    }

    /// The server's greeting, cleaned for display.
    pub fn welcome(&self) -> Option<&str> {
        self.welcome.as_deref()
    }

    pub async fn change_directory(&mut self, path: &str) -> Result<(), AppError> {
        validate_command_argument(path)
            .map_err(|_| AppError::InvalidInput("That folder name is not allowed.".into()))?;
        self.stream.cwd(path).await.map_err(map_ftp_error)
    }

    pub async fn working_directory(&mut self) -> Result<String, AppError> {
        let path = self.stream.pwd().await.map_err(map_ftp_error)?;
        Ok(sanitize_display(&path))
    }

    /// Lists a folder, moving into it first when a path is given. If the move
    /// fails the session stays where it was.
    pub async fn list_directory(&mut self, path: Option<&str>) -> Result<Directory, AppError> {
        if let Some(path) = path {
            self.change_directory(path).await?;
        }
        let lines = self.list_lines(None).await?;
        let format = if self.use_mlsd {
            ListFormat::Mlsd
        } else {
            ListFormat::List
        };
        Ok(Directory {
            path: self.working_directory().await?,
            listing: parse_listing(&lines, format),
        })
    }

    /// Lists a path without moving into it, for commands such as `ls somewhere`.
    pub async fn list_path(&mut self, path: Option<&str>) -> Result<Listing, AppError> {
        if let Some(path) = path {
            validate_command_argument(path)
                .map_err(|_| AppError::InvalidInput("That folder name is not allowed.".into()))?;
        }
        let lines = self.list_lines(path).await?;
        let format = if self.use_mlsd {
            ListFormat::Mlsd
        } else {
            ListFormat::List
        };
        Ok(parse_listing(&lines, format))
    }

    async fn list_lines(&mut self, path: Option<&str>) -> Result<Vec<String>, AppError> {
        loop {
            let result = if self.use_mlsd {
                self.stream.mlsd(path).await
            } else {
                self.stream.list(path).await
            };
            match result {
                Err(error) if is_unsupported(&error) && self.fall_back() => {}
                other => return other.map_err(map_ftp_error),
            }
        }
    }

    /// Steps down to the next older way of doing something: PASV instead of
    /// EPSV first, then LIST instead of MLSD. A refused data command does not
    /// say which of the two it disliked, so the data mode is tried first.
    /// Returns false when nothing is left to try.
    fn fall_back(&mut self) -> bool {
        if self.mode == Mode::ExtendedPassive {
            self.mode = Mode::Passive;
            self.stream.set_mode(Mode::Passive);
            return true;
        }
        if self.use_mlsd {
            self.use_mlsd = false;
            return true;
        }
        false
    }

    /// Switches from EPSV to PASV for servers that do not know EPSV. Returns
    /// false when PASV is already in use.
    pub(super) fn fall_back_to_passive(&mut self) -> bool {
        if self.mode != Mode::ExtendedPassive {
            return false;
        }
        self.mode = Mode::Passive;
        self.stream.set_mode(Mode::Passive);
        true
    }

    /// Round-trip time of a NOOP, which also keeps the connection alive.
    pub async fn ping(&mut self) -> Result<Duration, AppError> {
        let started = Instant::now();
        self.stream.noop().await.map_err(map_ftp_error)?;
        Ok(started.elapsed())
    }

    pub async fn disconnect(&mut self) {
        let _ = self.stream.quit().await;
    }
}

/// One connection to a server, over FTP or SFTP. Everything the app does with
/// a server goes through this, so the two protocols look the same to the rest of it.
pub enum FtpSession {
    Ftp(FtpClient),
    Sftp(super::sftp::SftpClient),
}

macro_rules! forward {
    ($self:ident, $client:ident => $call:expr) => {
        match $self {
            FtpSession::Ftp($client) => $call,
            FtpSession::Sftp($client) => $call,
        }
    };
}

impl FtpSession {
    pub async fn connect(params: ConnectParams) -> Result<Self, AppError> {
        if params.encryption == Encryption::Sftp {
            Ok(Self::Sftp(super::sftp::SftpClient::connect(&params).await?))
        } else {
            Ok(Self::Ftp(FtpClient::connect(params).await?))
        }
    }

    pub fn set_rate_limit(&mut self, bytes_per_second: u64) {
        forward!(self, client => client.set_rate_limit(bytes_per_second));
    }

    /// The server's greeting, cleaned for display. SFTP has none.
    pub fn welcome(&self) -> Option<&str> {
        match self {
            Self::Ftp(client) => client.welcome(),
            Self::Sftp(_) => None,
        }
    }

    pub async fn change_directory(&mut self, path: &str) -> Result<(), AppError> {
        forward!(self, client => client.change_directory(path).await)
    }

    pub async fn working_directory(&mut self) -> Result<String, AppError> {
        match self {
            Self::Ftp(client) => client.working_directory().await,
            Self::Sftp(client) => Ok(client.working_directory()),
        }
    }

    pub async fn list_directory(&mut self, path: Option<&str>) -> Result<Directory, AppError> {
        forward!(self, client => client.list_directory(path).await)
    }

    pub async fn list_path(&mut self, path: Option<&str>) -> Result<Listing, AppError> {
        forward!(self, client => client.list_path(path).await)
    }

    pub async fn ping(&mut self) -> Result<Duration, AppError> {
        forward!(self, client => client.ping().await)
    }

    pub async fn disconnect(&mut self) {
        forward!(self, client => client.disconnect().await);
    }

    pub async fn file_size(&mut self, path: &str) -> Result<Option<u64>, AppError> {
        forward!(self, client => client.file_size(path).await)
    }

    pub async fn make_directory(&mut self, path: &str) -> Result<(), AppError> {
        forward!(self, client => client.make_directory(path).await)
    }

    pub async fn remove_directory(&mut self, path: &str) -> Result<(), AppError> {
        forward!(self, client => client.remove_directory(path).await)
    }

    pub async fn remove_file(&mut self, path: &str) -> Result<(), AppError> {
        forward!(self, client => client.remove_file(path).await)
    }

    pub async fn rename(&mut self, from: &str, to: &str) -> Result<(), AppError> {
        forward!(self, client => client.rename(from, to).await)
    }

    pub async fn change_mode(&mut self, path: &str, mode: u16) -> Result<(), AppError> {
        forward!(self, client => client.change_mode(path, mode).await)
    }

    pub async fn download(
        &mut self,
        remote: &str,
        part: &std::path::Path,
        resume_from: u64,
        signal: &mut tokio::sync::watch::Receiver<Signal>,
        progress: &mut (impl FnMut(u64) + Send),
    ) -> Result<Finished, AppError> {
        forward!(self, client => client.download(remote, part, resume_from, signal, progress).await)
    }

    pub async fn upload(
        &mut self,
        local: &std::path::Path,
        remote: &str,
        resume_from: u64,
        signal: &mut tokio::sync::watch::Receiver<Signal>,
        progress: &mut (impl FnMut(u64) + Send),
    ) -> Result<Finished, AppError> {
        forward!(self, client => client.upload(local, remote, resume_from, signal, progress).await)
    }

    /// Sends one FTP command as given. Only FTP has such commands.
    pub async fn send_raw(&mut self, command: &str) -> Result<Reply, AppError> {
        match self {
            Self::Ftp(client) => client.send_raw(command).await,
            Self::Sftp(_) => Err(AppError::InvalidInput(
                "Raw commands are an FTP feature and are not available over SFTP.".into(),
            )),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::strip_reply_code;

    #[test]
    fn removes_a_repeated_status_code() {
        assert_eq!(
            strip_reply_code("500 Unknown command", 500),
            "Unknown command"
        );
        assert_eq!(
            strip_reply_code("257 \"/\" is the current directory", 257),
            "\"/\" is the current directory"
        );
        assert_eq!(
            strip_reply_code("250-Folder changed", 250),
            "Folder changed"
        );
    }

    #[test]
    fn keeps_text_that_only_starts_with_digits() {
        assert_eq!(strip_reply_code("5000 files", 500), "5000 files");
        assert_eq!(strip_reply_code("No such file", 550), "No such file");
        assert_eq!(strip_reply_code("  ", 200), "");
    }
}
