use std::collections::BTreeMap;
use std::path::PathBuf;

use super::json_file;
use crate::error::AppError;

/// Certificates the user chose to trust, keyed by host and port. Only the
/// fingerprint is kept, so a replaced certificate is asked about again.
pub struct TrustStore {
    path: PathBuf,
}

fn key(host: &str, port: u16) -> String {
    format!("{}:{port}", host.to_ascii_lowercase())
}

impl TrustStore {
    pub fn new(path: PathBuf) -> Self {
        Self { path }
    }

    pub fn fingerprint(&self, host: &str, port: u16) -> Result<Option<String>, AppError> {
        let mut trusted: BTreeMap<String, String> = json_file::read(&self.path)?;
        Ok(trusted.remove(&key(host, port)))
    }

    /// Every trusted certificate as `host:port` with its fingerprint.
    pub fn all(&self) -> Result<Vec<(String, String)>, AppError> {
        let trusted: BTreeMap<String, String> = json_file::read(&self.path)?;
        Ok(trusted.into_iter().collect())
    }

    pub fn forget(&self, host: &str, port: u16) -> Result<(), AppError> {
        let mut trusted: BTreeMap<String, String> = json_file::read(&self.path)?;
        if trusted.remove(&key(host, port)).is_some() {
            json_file::write(&self.path, &trusted)?;
        }
        Ok(())
    }

    pub fn trust(&self, host: &str, port: u16, fingerprint: &str) -> Result<(), AppError> {
        let mut trusted: BTreeMap<String, String> = json_file::read(&self.path)?;
        trusted.insert(key(host, port), fingerprint.to_string());
        json_file::write(&self.path, &trusted)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store() -> (tempfile::TempDir, TrustStore) {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = TrustStore::new(directory.path().join("trusted.json"));
        (directory, store)
    }

    #[test]
    fn unknown_hosts_have_no_fingerprint() {
        let (_directory, store) = store();
        assert_eq!(store.fingerprint("files.test", 21).expect("read"), None);
    }

    #[test]
    fn trust_is_per_host_and_port() {
        let (_directory, store) = store();
        store.trust("files.test", 21, "AA").expect("trust");
        assert_eq!(
            store.fingerprint("files.test", 21).expect("read"),
            Some("AA".into())
        );
        assert_eq!(store.fingerprint("files.test", 2121).expect("read"), None);
        assert_eq!(store.fingerprint("other.test", 21).expect("read"), None);
    }

    #[test]
    fn host_names_are_case_insensitive() {
        let (_directory, store) = store();
        store.trust("Files.Test", 21, "AA").expect("trust");
        assert_eq!(
            store.fingerprint("files.test", 21).expect("read"),
            Some("AA".into())
        );
    }

    #[test]
    fn a_forgotten_certificate_is_asked_about_again() {
        let (_directory, store) = store();
        store.trust("files.test", 21, "AA").expect("trust");
        store.trust("other.test", 21, "BB").expect("trust");
        store.forget("Files.Test", 21).expect("forget");
        assert_eq!(store.fingerprint("files.test", 21).expect("read"), None);
        assert_eq!(
            store.all().expect("all"),
            vec![("other.test:21".to_string(), "BB".to_string())]
        );
    }

    #[test]
    fn trusting_again_replaces_the_fingerprint() {
        let (_directory, store) = store();
        store.trust("files.test", 21, "AA").expect("trust");
        store.trust("files.test", 21, "BB").expect("trust");
        assert_eq!(
            store.fingerprint("files.test", 21).expect("read"),
            Some("BB".into())
        );
    }
}
