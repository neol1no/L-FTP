//! Reading servers from another client's site list.

use std::path::{Path, PathBuf};

use serde::Serialize;

use super::model::{Encryption, ServerInput};
use super::store::ServerStore;
use crate::error::AppError;

const MAX_FILE_BYTES: u64 = 8 * 1024 * 1024;

#[derive(Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportSummary {
    pub imported: usize,
    /// One line per site that was left out, saying why.
    pub skipped: Vec<String>,
}

/// Where FileZilla keeps its sites on Windows, if the file is there.
pub fn filezilla_default_path() -> Option<PathBuf> {
    let path = PathBuf::from(std::env::var_os("APPDATA")?)
        .join("FileZilla")
        .join("sitemanager.xml");
    path.is_file().then_some(path)
}

fn text_of(node: roxmltree::Node<'_, '_>, tag: &str) -> String {
    node.children()
        .find(|child| child.has_tag_name(tag))
        .and_then(|child| child.text())
        .unwrap_or_default()
        .trim()
        .to_string()
}

/// FileZilla writes the protocol as a number. Only the ones this app speaks
/// become servers.
fn encryption_of(protocol: &str) -> Result<Encryption, &'static str> {
    match protocol {
        // Plain FTP asks to upgrade to TLS first, which is what FTPS here does.
        "" | "0" | "4" => Ok(Encryption::Ftps),
        "6" => Ok(Encryption::Plain),
        "1" => Ok(Encryption::Sftp),
        "3" => Err("uses implicit FTPS, which this app does not support"),
        _ => Err("uses a protocol this app does not support"),
    }
}

/// The site list of FileZilla's `sitemanager.xml`. Folders become the group.
pub fn parse_filezilla(xml: &str) -> Result<Vec<Result<ServerInput, String>>, AppError> {
    let document = roxmltree::Document::parse(xml)
        .map_err(|_| AppError::InvalidInput("That file is not a FileZilla site list.".into()))?;
    let mut sites = Vec::new();
    for node in document
        .descendants()
        .filter(|node| node.has_tag_name("Server"))
    {
        let host = text_of(node, "Host");
        let name = match text_of(node, "Name") {
            name if name.is_empty() => host.clone(),
            name => name,
        };
        let group = node
            .ancestors()
            .filter(|ancestor| ancestor.has_tag_name("Folder"))
            .filter_map(|folder| {
                folder
                    .children()
                    .find(|child| child.is_text() && !child.text().unwrap_or("").trim().is_empty())
                    .and_then(|child| child.text())
                    .map(|text| text.trim().to_string())
            })
            .collect::<Vec<_>>()
            .into_iter()
            .rev()
            .collect::<Vec<_>>()
            .join(" / ");
        let encryption = match encryption_of(&text_of(node, "Protocol")) {
            Ok(encryption) => encryption,
            Err(reason) => {
                sites.push(Err(format!("{name} {reason}")));
                continue;
            }
        };
        sites.push(Ok(ServerInput {
            id: None,
            name,
            host,
            port: text_of(node, "Port")
                .parse()
                .unwrap_or(if encryption == Encryption::Sftp {
                    22
                } else {
                    21
                }),
            user: text_of(node, "User"),
            encryption,
            start_folder: String::new(),
            group,
            key_path: String::new(),
            plain_ftp_confirmed: false,
        }));
    }
    Ok(sites)
}

pub fn import_filezilla(path: &Path, store: &ServerStore) -> Result<ImportSummary, AppError> {
    let size = std::fs::metadata(path)
        .map_err(|error| AppError::Local {
            path: path.display().to_string(),
            reason: error.to_string(),
        })?
        .len();
    if size > MAX_FILE_BYTES {
        return Err(AppError::InvalidInput("That file is too large.".into()));
    }
    let xml = std::fs::read_to_string(path).map_err(|error| AppError::Local {
        path: path.display().to_string(),
        reason: error.to_string(),
    })?;
    let existing = store.list()?;
    let mut summary = ImportSummary::default();
    for site in parse_filezilla(&xml)? {
        let input = match site {
            Ok(input) => input,
            Err(reason) => {
                summary.skipped.push(reason);
                continue;
            }
        };
        let name = input.name.clone();
        if existing.iter().any(|server| {
            server.host == input.host && server.port == input.port && server.user == input.user
        }) {
            summary.skipped.push(format!("{name} is already saved"));
            continue;
        }
        match store.save(input) {
            Ok(_) => summary.imported += 1,
            Err(AppError::PlainFtpNotConfirmed) => summary.skipped.push(format!(
                "{name} uses plain FTP. Add it by hand to confirm the risk"
            )),
            Err(error) => summary.skipped.push(format!("{name}: {error}")),
        }
    }
    Ok(summary)
}

#[cfg(test)]
mod tests {
    use super::*;

    const SITES: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<FileZilla3>
  <Servers>
    <Folder expanded="1">Work
      <Folder expanded="0">Clients
        <Server>
          <Host>ftp.example.com</Host><Port>2121</Port><Protocol>4</Protocol>
          <User>demo</User><Pass encoding="base64">c2VjcmV0</Pass><Name>Example</Name>
        </Server>
      </Folder>
      <Server>
        <Host>sftp.example.com</Host><Port>22</Port><Protocol>1</Protocol><User>a</User><Name>Secure</Name>
      </Server>
    </Folder>
    <Server>
      <Host>old.example.com</Host><Protocol>6</Protocol><User>b</User>
    </Server>
  </Servers>
</FileZilla3>"#;

    #[test]
    fn reads_sites_with_their_folders_and_protocols() {
        let sites = parse_filezilla(SITES).expect("parse");

        let first = sites[0].as_ref().expect("first site");
        assert_eq!(first.name, "Example");
        assert_eq!((first.host.as_str(), first.port), ("ftp.example.com", 2121));
        assert_eq!(first.group, "Work / Clients");
        assert_eq!(first.encryption, Encryption::Ftps);
        let sftp = sites[1].as_ref().expect("second site");
        assert_eq!((sftp.encryption, sftp.port), (Encryption::Sftp, 22));
        let plain = sites[2].as_ref().expect("third site");
        assert_eq!(plain.name, "old.example.com");
        assert_eq!(plain.encryption, Encryption::Plain);
        assert_eq!(plain.port, 21);
    }

    #[test]
    fn the_imported_file_never_carries_a_password() {
        let folder = tempfile::tempdir().expect("tempdir");
        let file = folder.path().join("sitemanager.xml");
        std::fs::write(&file, SITES).expect("write");
        let store = ServerStore::new(folder.path().join("servers.json"));

        let summary = import_filezilla(&file, &store).expect("import");
        let again = import_filezilla(&file, &store).expect("import again");

        assert_eq!(summary.imported, 2);
        assert_eq!(summary.skipped.len(), 1);
        assert_eq!(again.imported, 0);
        let saved = std::fs::read_to_string(folder.path().join("servers.json")).expect("read");
        assert!(!saved.contains("secret") && !saved.contains("c2VjcmV0"));
    }

    #[test]
    fn something_that_is_not_xml_is_refused() {
        assert!(parse_filezilla("not xml").is_err());
    }
}
