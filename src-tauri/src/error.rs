use serde::ser::SerializeStruct;
use serde::{Serialize, Serializer};

use crate::ftp::tls::CertificateInfo;

/// Every failure the frontend can see. Messages say what happened and what to
/// do, because they are shown to the user as written.
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("Could not reach {host}:{port}. Check the address and your network connection.")]
    Unreachable { host: String, port: u16 },
    #[error("Login failed. Check the user name and password.")]
    LoginFailed,
    #[error("The server's certificate is not trusted.")]
    UntrustedCertificate(Box<CertificateInfo>),
    #[error("The server does not support encryption. Edit the server to use plain FTP only if you accept the risk.")]
    EncryptionUnsupported,
    #[error("Plain FTP is not confirmed for this server. Edit the server and confirm it first.")]
    PlainFtpNotConfirmed,
    #[error("This connection is closed. Connect again.")]
    SessionNotFound,
    #[error("The server replied: {0}")]
    ServerReply(String),
    #[error("Network error: {0}")]
    Network(String),
    #[error("The file was not transferred completely. Try the transfer again.")]
    SizeMismatch,
    #[error("Secure connection failed: {0}")]
    Tls(String),
    #[error("Could not check for or install an update: {0}")]
    Update(String),
    #[error("Could not read or write the saved settings: {0}")]
    Storage(String),
    #[error("The system keychain refused the request: {0}")]
    Keychain(String),
    #[error("Could not access {path}: {reason}")]
    Local { path: String, reason: String },
    #[error("{0}")]
    InvalidInput(String),
}

impl AppError {
    /// True when the server refused another connection because of its limit.
    pub fn is_connection_limit(&self) -> bool {
        match self {
            Self::ServerReply(reply) => {
                let lower = reply.to_ascii_lowercase();
                reply.starts_with("421") || lower.contains("too many")
            }
            _ => false,
        }
    }

    /// True when a dropped or unreachable connection may have caused the failure,
    /// so trying again can help.
    pub fn is_connection_problem(&self) -> bool {
        matches!(self, Self::Network(_) | Self::Unreachable { .. })
    }

    fn code(&self) -> &'static str {
        match self {
            Self::Unreachable { .. } => "unreachable",
            Self::LoginFailed => "login_failed",
            Self::UntrustedCertificate(_) => "untrusted_certificate",
            Self::EncryptionUnsupported => "encryption_unsupported",
            Self::PlainFtpNotConfirmed => "plain_ftp_not_confirmed",
            Self::SessionNotFound => "session_not_found",
            Self::ServerReply(_) => "server_reply",
            Self::Network(_) => "network",
            Self::SizeMismatch => "size_mismatch",
            Self::Tls(_) => "tls",
            Self::Update(_) => "update_failed",
            Self::Storage(_) => "storage",
            Self::Keychain(_) => "keychain",
            Self::Local { .. } => "local",
            Self::InvalidInput(_) => "invalid_input",
        }
    }
}

impl Serialize for AppError {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        let mut state = serializer.serialize_struct("AppError", 3)?;
        state.serialize_field("code", self.code())?;
        state.serialize_field("message", &self.to_string())?;
        let certificate = match self {
            Self::UntrustedCertificate(info) => Some(info.as_ref()),
            _ => None,
        };
        state.serialize_field("certificate", &certificate)?;
        state.end()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serializes_code_and_message() {
        let json = serde_json::to_value(AppError::LoginFailed).expect("serialize");
        assert_eq!(json["code"], "login_failed");
        assert_eq!(
            json["message"],
            "Login failed. Check the user name and password."
        );
        assert!(json["certificate"].is_null());
    }

    #[test]
    fn carries_certificate_details_for_the_trust_prompt() {
        let error = AppError::UntrustedCertificate(Box::new(CertificateInfo {
            host: "files.test".into(),
            port: 21,
            subject: "CN=files.test".into(),
            issuer: "CN=files.test".into(),
            expires_at: 1,
            fingerprint_sha256: "AA".into(),
            reason: "It could not be verified.".into(),
        }));
        let json = serde_json::to_value(error).expect("serialize");
        assert_eq!(json["code"], "untrusted_certificate");
        assert_eq!(json["certificate"]["fingerprintSha256"], "AA");
        assert_eq!(json["certificate"]["host"], "files.test");
    }

    #[test]
    fn recognizes_a_server_connection_limit() {
        assert!(AppError::ServerReply("421 Too many users".into()).is_connection_limit());
        assert!(
            AppError::ServerReply("530 Too many connections from your IP".into())
                .is_connection_limit()
        );
        assert!(!AppError::ServerReply("550 No such file".into()).is_connection_limit());
        assert!(!AppError::LoginFailed.is_connection_limit());
    }

    #[test]
    fn messages_name_the_host_and_port() {
        let message = AppError::Unreachable {
            host: "files.test".into(),
            port: 2121,
        }
        .to_string();
        assert!(message.contains("files.test:2121"));
    }
}
