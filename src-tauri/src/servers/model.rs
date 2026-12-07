use serde::{Deserialize, Serialize};

use crate::error::AppError;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Encryption {
    /// Explicit FTPS: connect in plain text, then upgrade with AUTH TLS.
    Ftps,
    Plain,
    /// SSH file transfer, which is a different protocol that only shares the name.
    Sftp,
}

/// A saved server. The password lives in the system keychain, never here.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerConfig {
    pub id: String,
    pub name: String,
    pub host: String,
    pub port: u16,
    pub user: String,
    pub encryption: Encryption,
    pub start_folder: String,
    /// A name that sorts servers into folders in the connect list, empty for none.
    #[serde(default)]
    pub group: String,
    /// A private key file to log in with instead of the password. Only for SFTP.
    #[serde(default)]
    pub key_path: String,
    /// The user accepted that this server is reached without encryption.
    pub plain_ftp_confirmed: bool,
}

/// What the frontend sends when saving. An empty `id` creates a new server.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerInput {
    pub id: Option<String>,
    pub name: String,
    pub host: String,
    pub port: u16,
    pub user: String,
    pub encryption: Encryption,
    pub start_folder: String,
    #[serde(default)]
    pub group: String,
    #[serde(default)]
    pub key_path: String,
    pub plain_ftp_confirmed: bool,
}

const MAX_GROUP_CHARS: usize = 40;

fn has_control_character(text: &str) -> bool {
    text.chars().any(char::is_control)
}

impl ServerInput {
    /// Values here end up in FTP commands and the connection address, so they
    /// are checked before anything is saved.
    pub fn validate(&self) -> Result<(), AppError> {
        let invalid = |message: &str| Err(AppError::InvalidInput(message.to_string()));
        if self.name.trim().is_empty() {
            return invalid("Enter a name for this server.");
        }
        if self.host.trim().is_empty() {
            return invalid("Enter the server address.");
        }
        if self.host.chars().any(|c| c.is_whitespace() || c == '/') {
            return invalid("The server address must be a host name or IP address only.");
        }
        if self.port == 0 {
            return invalid("The port must be between 1 and 65535.");
        }
        if self.user.trim().is_empty() {
            return invalid("Enter a user name.");
        }
        if self.group.chars().count() > MAX_GROUP_CHARS {
            return invalid("A group name can have up to 40 characters.");
        }
        if [
            &self.name,
            &self.host,
            &self.user,
            &self.start_folder,
            &self.group,
            &self.key_path,
        ]
        .into_iter()
        .any(|text| has_control_character(text))
        {
            return invalid("Values cannot contain line breaks or control characters.");
        }
        if self.encryption == Encryption::Plain && !self.plain_ftp_confirmed {
            return Err(AppError::PlainFtpNotConfirmed);
        }
        Ok(())
    }

    pub fn into_config(self, id: String) -> ServerConfig {
        ServerConfig {
            id,
            name: self.name.trim().to_string(),
            host: self.host.trim().to_string(),
            port: self.port,
            user: self.user.trim().to_string(),
            encryption: self.encryption,
            start_folder: self.start_folder,
            group: self.group.trim().to_string(),
            key_path: self.key_path.trim().to_string(),
            plain_ftp_confirmed: self.encryption == Encryption::Plain && self.plain_ftp_confirmed,
        }
    }
}

#[cfg(test)]
pub fn sample_input() -> ServerInput {
    ServerInput {
        id: None,
        name: "My website".into(),
        host: "ftp.example.com".into(),
        port: 21,
        user: "demo".into(),
        encryption: Encryption::Ftps,
        start_folder: "/public_html".into(),
        group: String::new(),
        key_path: String::new(),
        plain_ftp_confirmed: false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_a_complete_ftps_server() {
        assert!(sample_input().validate().is_ok());
    }

    #[test]
    fn rejects_missing_fields() {
        for broken in [
            ServerInput {
                name: " ".into(),
                ..sample_input()
            },
            ServerInput {
                host: String::new(),
                ..sample_input()
            },
            ServerInput {
                user: String::new(),
                ..sample_input()
            },
            ServerInput {
                port: 0,
                ..sample_input()
            },
        ] {
            assert!(matches!(broken.validate(), Err(AppError::InvalidInput(_))));
        }
    }

    #[test]
    fn rejects_addresses_that_are_not_a_host() {
        for host in ["ftp.example.com/path", "ftp example.com", "ftp://x"] {
            let input = ServerInput {
                host: host.into(),
                ..sample_input()
            };
            assert!(input.validate().is_err(), "{host}");
        }
    }

    #[test]
    fn rejects_line_breaks_that_could_inject_commands() {
        let input = ServerInput {
            start_folder: "/a\r\nDELE b".into(),
            ..sample_input()
        };
        assert!(matches!(input.validate(), Err(AppError::InvalidInput(_))));
        let input = ServerInput {
            user: "me\nPASS x".into(),
            ..sample_input()
        };
        assert!(input.validate().is_err());
    }

    #[test]
    fn plain_ftp_needs_confirmation() {
        let input = ServerInput {
            encryption: Encryption::Plain,
            plain_ftp_confirmed: false,
            ..sample_input()
        };
        assert!(matches!(
            input.validate(),
            Err(AppError::PlainFtpNotConfirmed)
        ));
        let confirmed = ServerInput {
            plain_ftp_confirmed: true,
            ..input
        };
        assert!(confirmed.validate().is_ok());
    }

    #[test]
    fn ftps_servers_never_store_a_plain_confirmation() {
        let config = ServerInput {
            plain_ftp_confirmed: true,
            ..sample_input()
        }
        .into_config("id".into());
        assert!(!config.plain_ftp_confirmed);
    }

    #[test]
    fn a_group_name_is_trimmed_and_limited() {
        let grouped = ServerInput {
            group: "  Work  ".into(),
            ..sample_input()
        };
        assert_eq!(grouped.clone().into_config("id".into()).group, "Work");
        let too_long = ServerInput {
            group: "x".repeat(41),
            ..sample_input()
        };
        assert!(too_long.validate().is_err());
    }
}
