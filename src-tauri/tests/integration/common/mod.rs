//! Shared by several test crates, and each one uses only part of it.
#![allow(dead_code)]

use std::io::{BufRead, BufReader};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};

use ftp_client_lib::ftp::session::ConnectParams;
use ftp_client_lib::servers::model::Encryption;

pub const USER: &str = "demo";
pub const PASSWORD: &str = "demo-pass";

#[derive(Default)]
pub struct ServerOptions {
    pub tls: bool,
    pub no_mlsd: bool,
    pub max_connections: Option<u32>,
    pub no_rest: bool,
    pub no_epsv: bool,
    pub no_size: bool,
    pub throttle_kb_per_second: Option<u32>,
}

/// A throwaway pyftpdlib server rooted in a temporary folder.
pub struct TestServer {
    child: Child,
    pub port: u16,
    /// SHA-256 fingerprint of the server certificate, empty without TLS.
    pub fingerprint: String,
    pub root: tempfile::TempDir,
}

fn python() -> PathBuf {
    if let Ok(path) = std::env::var("FTP_TEST_PYTHON") {
        return PathBuf::from(path);
    }
    let repository = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..");
    for candidate in [".venv/Scripts/python.exe", ".venv/bin/python"] {
        let path = repository.join(candidate);
        if path.exists() {
            return path;
        }
    }
    PathBuf::from("python")
}

impl TestServer {
    pub fn start(options: ServerOptions) -> Self {
        let root = tempfile::tempdir().expect("temporary folder");
        let script = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("tests")
            .join("servers")
            .join("ftp_server.py");
        let mut command = Command::new(python());
        command
            .arg(script)
            .arg("--root")
            .arg(root.path())
            .stdout(Stdio::piped());
        if options.tls {
            command.arg("--tls");
        }
        if options.no_mlsd {
            command.arg("--no-mlsd");
        }
        if options.no_size {
            command.arg("--no-size");
        }
        if options.no_epsv {
            command.arg("--no-epsv");
        }
        if options.no_rest {
            command.arg("--no-rest");
        }
        if let Some(rate) = options.throttle_kb_per_second {
            command.arg("--throttle").arg(rate.to_string());
        }
        if let Some(limit) = options.max_connections {
            command.arg("--max-connections").arg(limit.to_string());
        }
        let mut child = command.spawn().unwrap_or_else(|error| {
            panic!("could not start the test FTP server (install pyftpdlib and pyOpenSSL, or set FTP_TEST_PYTHON): {error}")
        });
        let stdout = child.stdout.take().expect("server output");
        let mut line = String::new();
        BufReader::new(stdout)
            .read_line(&mut line)
            .expect("server did not report readiness");
        let mut parts = line.trim().splitn(3, ' ');
        assert_eq!(
            parts.next(),
            Some("READY"),
            "unexpected server output: {line}"
        );
        let port = parts.next().and_then(|p| p.parse().ok()).expect("port");
        let fingerprint = parts.next().unwrap_or_default().to_string();
        Self {
            child,
            port,
            fingerprint,
            root,
        }
    }

    pub fn params(&self, encryption: Encryption) -> ConnectParams {
        ConnectParams {
            server_id: "test-server".into(),
            key_path: String::new(),
            proxy: None,
            host: "127.0.0.1".into(),
            port: self.port,
            user: USER.into(),
            password: PASSWORD.into(),
            encryption,
            pinned_fingerprint: None,
            start_folder: String::new(),
        }
    }

    pub fn write_file(&self, relative: &str, contents: &[u8]) {
        let path = self.root.path().join(relative);
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).expect("create folders");
        }
        std::fs::write(path, contents).expect("write file");
    }
}

impl Drop for TestServer {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

/// A throwaway SFTP server rooted in a temporary folder.
pub struct SftpTestServer {
    child: Child,
    pub port: u16,
    /// SHA-256 fingerprint of the host key, in the colon-separated form the app shows.
    pub fingerprint: String,
    /// A private key that may log in without a password.
    pub key_file: PathBuf,
    pub root: tempfile::TempDir,
    _keys: tempfile::TempDir,
}

impl SftpTestServer {
    pub fn start() -> Self {
        let root = tempfile::tempdir().expect("temporary folder");
        let keys = tempfile::tempdir().expect("temporary folder");
        let script = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("tests")
            .join("servers")
            .join("sftp_server.py");
        let mut child = Command::new(python())
            .arg(script)
            .arg("--root")
            .arg(root.path())
            .arg("--keys")
            .arg(keys.path())
            .stdout(Stdio::piped())
            .spawn()
            .unwrap_or_else(|error| {
                panic!("could not start the test SFTP server (install asyncssh, or set FTP_TEST_PYTHON): {error}")
            });
        let stdout = child.stdout.take().expect("server output");
        let mut line = String::new();
        BufReader::new(stdout)
            .read_line(&mut line)
            .expect("server did not report readiness");
        let mut parts = line.trim().splitn(4, ' ');
        assert_eq!(parts.next(), Some("READY"), "unexpected output: {line}");
        let port = parts.next().and_then(|p| p.parse().ok()).expect("port");
        let fingerprint = parts.next().unwrap_or_default().to_string();
        let key_file = PathBuf::from(parts.next().unwrap_or_default());
        Self {
            child,
            port,
            fingerprint,
            key_file,
            root,
            _keys: keys,
        }
    }

    pub fn params(&self, pinned: bool) -> ConnectParams {
        ConnectParams {
            server_id: "test-sftp".into(),
            key_path: String::new(),
            proxy: None,
            host: "127.0.0.1".into(),
            port: self.port,
            user: USER.into(),
            password: PASSWORD.into(),
            encryption: Encryption::Sftp,
            pinned_fingerprint: pinned.then(|| self.fingerprint.clone()),
            start_folder: String::new(),
        }
    }

    pub fn write_file(&self, relative: &str, contents: &[u8]) {
        let path = self.root.path().join(relative);
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).expect("create folders");
        }
        std::fs::write(path, contents).expect("write file");
    }
}

impl Drop for SftpTestServer {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}
