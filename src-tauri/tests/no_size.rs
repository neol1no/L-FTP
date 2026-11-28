//! Servers that answer "500 Unknown command" to SIZE must still work.

mod common;

use std::sync::Arc;
use std::time::{Duration, Instant};

use common::{ServerOptions, TestServer};
use ftp_client_lib::ftp::session::FtpSession;
use ftp_client_lib::servers::model::Encryption;
use ftp_client_lib::transfers::engine::TransferEngine;
use ftp_client_lib::transfers::model::{
    Direction, EventSink, Job, ProgressUpdate, TransferInfo, TransferStatus,
};
use ftp_client_lib::transfers::plan::{plan_upload, EntrySpec};

struct Silent;

impl EventSink for Silent {
    fn updated(&self, _info: &TransferInfo) {}
    fn progress(&self, _updates: &[ProgressUpdate]) {}
}

fn server_without_size() -> TestServer {
    TestServer::start(ServerOptions {
        no_size: true,
        ..ServerOptions::default()
    })
}

async fn connect(server: &TestServer) -> FtpSession {
    FtpSession::connect(server.params(Encryption::Plain))
        .await
        .expect("connect")
}

async fn wait_for(engine: &TransferEngine, wanted: TransferStatus) -> TransferInfo {
    let deadline = Instant::now() + Duration::from_secs(20);
    loop {
        if let Some(info) = engine.snapshot().into_iter().find(|i| i.status == wanted) {
            return info;
        }
        assert!(Instant::now() < deadline, "never reached {wanted:?}");
        tokio::time::sleep(Duration::from_millis(25)).await;
    }
}

#[tokio::test]
async fn the_server_really_rejects_size() {
    let server = server_without_size();
    let mut session = connect(&server).await;
    let reply = session.send_raw("SIZE /x").await.expect("reply");
    assert_eq!(reply.code, 500);
    assert!(
        !reply.text.starts_with("500"),
        "code repeated: {}",
        reply.text
    );
}

#[tokio::test]
async fn finds_file_sizes_from_a_listing() {
    let server = server_without_size();
    server.write_file("a.txt", b"12345");
    server.write_file("deep/b.txt", b"xy");
    let mut session = connect(&server).await;

    assert_eq!(session.file_size("/a.txt").await.expect("size"), Some(5));
    assert_eq!(
        session.file_size("/deep/b.txt").await.expect("size"),
        Some(2)
    );
    assert_eq!(session.file_size("/missing.txt").await.expect("size"), None);
    assert_eq!(
        session.file_size("/nowhere/c.txt").await.expect("size"),
        None
    );
    assert_eq!(session.file_size("/deep").await.expect("size"), None);
}

#[tokio::test]
async fn downloads_and_verifies_without_size() {
    let server = server_without_size();
    let content: Vec<u8> = (0..120_000).map(|n| (n % 200) as u8).collect();
    server.write_file("movie.bin", &content);
    let work = tempfile::tempdir().expect("tempdir");
    let engine = TransferEngine::new(Arc::new(Silent), 2);

    engine.enqueue(vec![Job {
        session_id: "s".into(),
        params: Arc::new(server.params(Encryption::Plain)),
        direction: Direction::Download,
        local_path: work.path().join("movie.bin"),
        remote_path: "/movie.bin".into(),
        name: "movie.bin".into(),
        destination: "downloads".into(),
        bytes_total: content.len() as u64,
    }]);

    wait_for(&engine, TransferStatus::Done).await;
    assert_eq!(
        std::fs::read(work.path().join("movie.bin")).expect("read"),
        content
    );
}

#[tokio::test]
async fn uploads_and_verifies_without_size() {
    let server = server_without_size();
    let work = tempfile::tempdir().expect("tempdir");
    std::fs::write(work.path().join("up.txt"), b"uploaded").expect("write");
    let engine = TransferEngine::new(Arc::new(Silent), 2);

    engine.enqueue(vec![Job {
        session_id: "s".into(),
        params: Arc::new(server.params(Encryption::Plain)),
        direction: Direction::Upload,
        local_path: work.path().join("up.txt"),
        remote_path: "/up.txt".into(),
        name: "up.txt".into(),
        destination: "/".into(),
        bytes_total: 8,
    }]);

    wait_for(&engine, TransferStatus::Done).await;
    assert_eq!(
        std::fs::read(server.root.path().join("up.txt")).expect("read"),
        b"uploaded"
    );
}

#[tokio::test]
async fn conflicts_are_still_found_without_size() {
    let server = server_without_size();
    server.write_file("same.txt", b"old");
    let work = tempfile::tempdir().expect("tempdir");
    std::fs::write(work.path().join("same.txt"), b"new!").expect("write");
    let mut session = connect(&server).await;

    let (items, _) = plan_upload(
        &mut session,
        work.path(),
        "/",
        &[EntrySpec {
            name: "same.txt".into(),
            is_directory: false,
            size: Some(4),
        }],
    )
    .await
    .expect("plan");

    assert_eq!(items[0].existing_size, Some(3));
}
