use std::sync::{Arc, Mutex};
use std::time::Duration;

use crate::common::{ServerOptions, TestServer};
use ftp_client_lib::ftp::file_io::{Finished, Signal};
use ftp_client_lib::ftp::session::FtpSession;
use ftp_client_lib::servers::model::Encryption;
use tokio::sync::watch;

fn sample(length: usize) -> Vec<u8> {
    (0..length).map(|index| (index % 251) as u8).collect()
}

async fn connect(server: &TestServer) -> FtpSession {
    FtpSession::connect(server.params(Encryption::Plain))
        .await
        .expect("connect")
}

fn running() -> (watch::Sender<Signal>, watch::Receiver<Signal>) {
    watch::channel(Signal::Run)
}

#[tokio::test]
async fn uploads_and_downloads_a_file_unchanged() {
    let server = TestServer::start(ServerOptions::default());
    let work = tempfile::tempdir().expect("tempdir");
    let source = work.path().join("source.bin");
    let content = sample(300_000);
    std::fs::write(&source, &content).expect("write");
    let (_sender, mut signal) = running();
    let mut session = connect(&server).await;

    let uploaded = session
        .upload(&source, "/copy.bin", 0, &mut signal, &mut |_| {})
        .await
        .expect("upload");
    assert_eq!(
        uploaded,
        Finished::Completed {
            bytes: content.len() as u64
        }
    );
    assert_eq!(
        std::fs::read(server.root.path().join("copy.bin")).expect("read"),
        content
    );

    let target = work.path().join("down.bin.part");
    let downloaded = session
        .download("/copy.bin", &target, 0, &mut signal, &mut |_| {})
        .await
        .expect("download");
    assert_eq!(
        downloaded,
        Finished::Completed {
            bytes: content.len() as u64
        }
    );
    assert_eq!(std::fs::read(&target).expect("read"), content);
}

#[tokio::test]
async fn transfers_over_tls_with_a_pinned_certificate() {
    let server = TestServer::start(ServerOptions {
        tls: true,
        ..ServerOptions::default()
    });
    let content = sample(100_000);
    server.write_file("remote.bin", &content);
    let mut params = server.params(Encryption::Ftps);
    params.pinned_fingerprint = Some(server.fingerprint.clone());
    let mut session = FtpSession::connect(params).await.expect("connect");
    let work = tempfile::tempdir().expect("tempdir");
    let target = work.path().join("remote.bin.part");
    let (_sender, mut signal) = running();

    session
        .download("/remote.bin", &target, 0, &mut signal, &mut |_| {})
        .await
        .expect("download");

    assert_eq!(std::fs::read(&target).expect("read"), content);
}

#[tokio::test]
async fn resumes_a_partial_download_with_rest() {
    let server = TestServer::start(ServerOptions::default());
    let content = sample(200_000);
    server.write_file("big.bin", &content);
    let work = tempfile::tempdir().expect("tempdir");
    let part = work.path().join("big.bin.part");
    std::fs::write(&part, &content[..70_000]).expect("write");
    let (_sender, mut signal) = running();
    let mut session = connect(&server).await;
    let first_progress = Arc::new(Mutex::new(None));
    let seen = Arc::clone(&first_progress);

    session
        .download("/big.bin", &part, 70_000, &mut signal, &mut |done| {
            seen.lock().expect("lock").get_or_insert(done);
        })
        .await
        .expect("download");

    assert_eq!(*first_progress.lock().expect("lock"), Some(70_000));
    assert_eq!(std::fs::read(&part).expect("read"), content);
}

#[tokio::test]
async fn restarts_from_zero_when_the_server_has_no_rest() {
    let server = TestServer::start(ServerOptions {
        no_rest: true,
        ..ServerOptions::default()
    });
    let content = sample(150_000);
    server.write_file("big.bin", &content);
    let work = tempfile::tempdir().expect("tempdir");
    let part = work.path().join("big.bin.part");
    std::fs::write(&part, &content[..50_000]).expect("write");
    let (_sender, mut signal) = running();
    let mut session = connect(&server).await;
    let reports = Arc::new(Mutex::new(Vec::new()));
    let seen = Arc::clone(&reports);

    session
        .download("/big.bin", &part, 50_000, &mut signal, &mut |done| {
            seen.lock().expect("lock").push(done);
        })
        .await
        .expect("download");

    assert_eq!(reports.lock().expect("lock").first(), Some(&0));
    assert_eq!(std::fs::read(&part).expect("read"), content);
}

#[tokio::test]
async fn a_fresh_download_does_not_send_rest_to_a_server_without_it() {
    let server = TestServer::start(ServerOptions {
        no_rest: true,
        ..ServerOptions::default()
    });
    let content = sample(20_000);
    server.write_file("plain.bin", &content);
    let work = tempfile::tempdir().expect("tempdir");
    let part = work.path().join("plain.bin.part");
    let (_sender, mut signal) = running();
    let mut session = connect(&server).await;

    session
        .download("/plain.bin", &part, 0, &mut signal, &mut |_| {})
        .await
        .expect("download");

    assert_eq!(std::fs::read(&part).expect("read"), content);
}

#[tokio::test]
async fn restarts_an_upload_from_zero_when_the_server_has_no_rest() {
    let server = TestServer::start(ServerOptions {
        no_rest: true,
        ..ServerOptions::default()
    });
    let content = sample(120_000);
    server.write_file("up.bin", &content[..40_000]);
    let work = tempfile::tempdir().expect("tempdir");
    let source = work.path().join("up.bin");
    std::fs::write(&source, &content).expect("write");
    let (_sender, mut signal) = running();
    let mut session = connect(&server).await;

    session
        .upload(&source, "/up.bin", 40_000, &mut signal, &mut |_| {})
        .await
        .expect("upload");

    assert_eq!(
        std::fs::read(server.root.path().join("up.bin")).expect("read"),
        content
    );
}

#[tokio::test]
async fn transfers_with_passive_mode_when_the_server_has_no_epsv() {
    let server = TestServer::start(ServerOptions {
        no_epsv: true,
        ..ServerOptions::default()
    });
    let content = sample(30_000);
    server.write_file("down.bin", &content);
    let work = tempfile::tempdir().expect("tempdir");
    let part = work.path().join("down.bin.part");
    let source = work.path().join("up.bin");
    std::fs::write(&source, &content).expect("write");
    let (_sender, mut signal) = running();
    let mut session = connect(&server).await;

    session
        .download("/down.bin", &part, 0, &mut signal, &mut |_| {})
        .await
        .expect("download");
    session
        .upload(&source, "/up.bin", 0, &mut signal, &mut |_| {})
        .await
        .expect("upload");

    assert_eq!(std::fs::read(&part).expect("read"), content);
    assert_eq!(
        std::fs::read(server.root.path().join("up.bin")).expect("read"),
        content
    );
}

#[tokio::test]
async fn a_rate_limit_slows_a_download() {
    let server = TestServer::start(ServerOptions::default());
    let content = sample(150_000);
    server.write_file("limited.bin", &content);
    let work = tempfile::tempdir().expect("tempdir");
    let part = work.path().join("limited.bin.part");
    let (_sender, mut signal) = running();
    let mut session = connect(&server).await;
    session.set_rate_limit(250_000);
    let started = std::time::Instant::now();

    session
        .download("/limited.bin", &part, 0, &mut signal, &mut |_| {})
        .await
        .expect("download");

    assert!(started.elapsed() >= std::time::Duration::from_millis(500));
    assert_eq!(std::fs::read(&part).expect("read"), content);
}

#[tokio::test]
async fn resumes_a_partial_upload() {
    let server = TestServer::start(ServerOptions::default());
    let content = sample(200_000);
    server.write_file("up.bin", &content[..80_000]);
    let work = tempfile::tempdir().expect("tempdir");
    let source = work.path().join("up.bin");
    std::fs::write(&source, &content).expect("write");
    let (_sender, mut signal) = running();
    let mut session = connect(&server).await;
    assert_eq!(
        session.file_size("/up.bin").await.expect("size"),
        Some(80_000)
    );

    session
        .upload(&source, "/up.bin", 80_000, &mut signal, &mut |_| {})
        .await
        .expect("upload");

    assert_eq!(
        std::fs::read(server.root.path().join("up.bin")).expect("read"),
        content
    );
}

#[tokio::test]
async fn pausing_stops_a_slow_download_and_keeps_the_part_file() {
    let server = TestServer::start(ServerOptions {
        throttle_kb_per_second: Some(200),
        ..ServerOptions::default()
    });
    let content = sample(2_000_000);
    server.write_file("slow.bin", &content);
    let work = tempfile::tempdir().expect("tempdir");
    let part = work.path().join("slow.bin.part");
    let (sender, mut signal) = running();
    let mut session = connect(&server).await;

    let stopper = tokio::spawn(async move {
        tokio::time::sleep(Duration::from_millis(800)).await;
        sender.send(Signal::Pause).expect("send");
        sender
    });
    let outcome = session
        .download("/slow.bin", &part, 0, &mut signal, &mut |_| {})
        .await
        .expect("download");
    let _sender = stopper.await.expect("join");

    assert_eq!(outcome, Finished::Interrupted(Signal::Pause));
    let kept = std::fs::metadata(&part).expect("metadata").len();
    assert!(kept > 0 && kept < content.len() as u64, "kept {kept} bytes");
}

#[tokio::test]
async fn a_dropped_controller_cancels_the_transfer() {
    let server = TestServer::start(ServerOptions {
        throttle_kb_per_second: Some(200),
        ..ServerOptions::default()
    });
    server.write_file("slow.bin", &sample(2_000_000));
    let work = tempfile::tempdir().expect("tempdir");
    let part = work.path().join("slow.bin.part");
    let (sender, mut signal) = running();
    let mut session = connect(&server).await;
    tokio::spawn(async move {
        tokio::time::sleep(Duration::from_millis(500)).await;
        drop(sender);
    });

    let outcome = session
        .download("/slow.bin", &part, 0, &mut signal, &mut |_| {})
        .await
        .expect("download");

    assert_eq!(outcome, Finished::Interrupted(Signal::Cancel));
}

#[tokio::test]
async fn reports_a_missing_remote_file_as_none() {
    let server = TestServer::start(ServerOptions::default());
    let mut session = connect(&server).await;
    assert_eq!(session.file_size("/missing.txt").await.expect("size"), None);
}

#[tokio::test]
async fn refuses_a_file_name_that_carries_a_second_command() {
    let server = TestServer::start(ServerOptions::default());
    let mut session = connect(&server).await;
    let result = session.file_size("a.txt\r\nDELE b.txt").await;
    assert!(result.is_err());
}
