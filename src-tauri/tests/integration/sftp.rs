use std::time::Duration;

use crate::common::SftpTestServer;
use ftp_client_lib::error::AppError;
use ftp_client_lib::ftp::file_io::{Finished, Signal};
use ftp_client_lib::ftp::session::FtpSession;
use tokio::sync::watch;

fn sample(length: usize) -> Vec<u8> {
    (0..length).map(|index| (index % 251) as u8).collect()
}

async fn connect(server: &SftpTestServer) -> FtpSession {
    FtpSession::connect(server.params(true))
        .await
        .expect("connect")
}

fn running() -> (watch::Sender<Signal>, watch::Receiver<Signal>) {
    watch::channel(Signal::Run)
}

#[tokio::test]
async fn asks_about_a_host_key_that_is_not_trusted_yet() {
    let server = SftpTestServer::start();

    let outcome = FtpSession::connect(server.params(false)).await;

    match outcome {
        Err(AppError::UntrustedCertificate(info)) => {
            assert_eq!(info.fingerprint_sha256, server.fingerprint);
            assert!(info.subject.contains("ssh-ed25519"));
        }
        other => panic!("expected the host key to be refused, got {:?}", other.err()),
    }
}

#[tokio::test]
async fn refuses_a_host_key_that_changed() {
    let server = SftpTestServer::start();
    let mut params = server.params(true);
    params.pinned_fingerprint = Some("00:11:22".into());

    let outcome = FtpSession::connect(params).await;

    assert!(
        matches!(outcome, Err(AppError::UntrustedCertificate(info)) if info.reason.contains("not the one"))
    );
}

#[tokio::test]
async fn a_wrong_password_is_a_failed_login() {
    let server = SftpTestServer::start();
    let mut params = server.params(true);
    params.password = "wrong".into();

    assert!(matches!(
        FtpSession::connect(params).await,
        Err(AppError::LoginFailed)
    ));
}

#[tokio::test]
async fn logs_in_with_a_key_file() {
    let server = SftpTestServer::start();
    let mut params = server.params(true);
    params.password = String::new();
    params.key_path = server.key_file.display().to_string();

    let mut session = FtpSession::connect(params).await.expect("connect");

    assert_eq!(session.working_directory().await.expect("pwd"), "/");
}

#[tokio::test]
async fn lists_changes_into_and_creates_folders() {
    let server = SftpTestServer::start();
    server.write_file("docs/a.txt", b"abc");
    let mut session = connect(&server).await;

    let root = session.list_directory(None).await.expect("list");
    session.make_directory("new").await.expect("mkdir");
    let docs = session.list_directory(Some("docs")).await.expect("cd");

    assert_eq!(root.listing.entries.len(), 1);
    assert_eq!(root.listing.entries[0].name, "docs");
    assert!(root.listing.entries[0].is_directory);
    assert_eq!(docs.path, "/docs");
    assert_eq!(docs.listing.entries[0].size, Some(3));
    assert!(server.root.path().join("new").is_dir());
    assert!(session.list_directory(Some("missing")).await.is_err());
}

#[tokio::test]
async fn renames_and_removes() {
    let server = SftpTestServer::start();
    server.write_file("old.txt", b"x");
    server.write_file("gone/inner.txt", b"y");
    let mut session = connect(&server).await;

    session.rename("old.txt", "new.txt").await.expect("rename");
    session.remove_file("gone/inner.txt").await.expect("rm");
    session.remove_directory("gone").await.expect("rmdir");

    assert!(server.root.path().join("new.txt").is_file());
    assert!(!server.root.path().join("gone").exists());
    assert_eq!(session.file_size("new.txt").await.expect("size"), Some(1));
    assert_eq!(session.file_size("nope").await.expect("size"), None);
}

#[tokio::test]
async fn uploads_downloads_and_resumes() {
    let server = SftpTestServer::start();
    let content = sample(300_000);
    let work = tempfile::tempdir().expect("tempdir");
    let source = work.path().join("up.bin");
    std::fs::write(&source, &content).expect("write");
    let (_sender, mut signal) = running();
    let mut session = connect(&server).await;

    let uploaded = session
        .upload(&source, "/up.bin", 0, &mut signal, &mut |_| {})
        .await
        .expect("upload");
    let part = work.path().join("down.bin.part");
    std::fs::write(&part, &content[..100_000]).expect("part");
    let first_progress = std::sync::Mutex::new(None);
    let downloaded = session
        .download("/up.bin", &part, 100_000, &mut signal, &mut |done| {
            first_progress.lock().expect("lock").get_or_insert(done);
        })
        .await
        .expect("download");

    assert_eq!(uploaded, Finished::Completed { bytes: 300_000 });
    assert_eq!(downloaded, Finished::Completed { bytes: 300_000 });
    assert_eq!(*first_progress.lock().expect("lock"), Some(100_000));
    assert_eq!(
        std::fs::read(server.root.path().join("up.bin")).expect("read"),
        content
    );
    assert_eq!(std::fs::read(&part).expect("read"), content);
}

#[tokio::test]
async fn pausing_stops_a_transfer() {
    let server = SftpTestServer::start();
    server.write_file("big.bin", &sample(4_000_000));
    let work = tempfile::tempdir().expect("tempdir");
    let part = work.path().join("big.bin.part");
    let (sender, mut signal) = running();
    let mut session = connect(&server).await;
    session.set_rate_limit(500_000);
    let pause = tokio::spawn(async move {
        tokio::time::sleep(Duration::from_millis(400)).await;
        sender.send(Signal::Pause).expect("pause");
        sender
    });

    let outcome = session
        .download("/big.bin", &part, 0, &mut signal, &mut |_| {})
        .await
        .expect("download");
    let _keep = pause.await.expect("pause task");

    assert_eq!(outcome, Finished::Interrupted(Signal::Pause));
    assert!(part.metadata().expect("part").len() > 0);
}

#[tokio::test]
async fn raw_commands_are_not_available() {
    let server = SftpTestServer::start();
    let mut session = connect(&server).await;

    assert!(session.send_raw("NOOP").await.is_err());
}

#[tokio::test]
async fn searches_and_measures_a_tree() {
    let server = SftpTestServer::start();
    server.write_file("top.log", b"12345");
    server.write_file("a/b/deep.log", b"123");
    server.write_file("a/b/keep.txt", b"12");
    let mut session = connect(&server).await;

    let found = ftp_client_lib::search::search_remote(&mut session, "/", "*.log")
        .await
        .expect("search");
    let size = ftp_client_lib::search::size_remote(&mut session, "/")
        .await
        .expect("size");

    assert_eq!(found.hits.len(), 2);
    assert_eq!((size.files, size.folders, size.bytes), (3, 2, 10));
}
