use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use crate::common::{ServerOptions, TestServer};
use ftp_client_lib::servers::model::Encryption;
use ftp_client_lib::transfers::engine::TransferEngine;
use ftp_client_lib::transfers::model::{
    Direction, EventSink, Job, ProgressUpdate, TransferInfo, TransferStatus,
};

#[derive(Default)]
struct Collected {
    updates: Mutex<Vec<TransferInfo>>,
    progress: Mutex<Vec<ProgressUpdate>>,
}

impl EventSink for Collected {
    fn updated(&self, info: &TransferInfo) {
        self.updates.lock().expect("lock").push(info.clone());
    }
    fn progress(&self, updates: &[ProgressUpdate]) {
        self.progress
            .lock()
            .expect("lock")
            .extend_from_slice(updates);
    }
}

fn sample(length: usize) -> Vec<u8> {
    (0..length).map(|index| (index % 249) as u8).collect()
}

fn engine(concurrency: usize) -> (TransferEngine, Arc<Collected>) {
    let sink = Arc::new(Collected::default());
    (TransferEngine::new(sink.clone(), concurrency), sink)
}

fn download_job(server: &TestServer, remote: &str, local: &Path, size: u64) -> Job {
    Job {
        session_id: "s".into(),
        params: Arc::new(server.params(Encryption::Plain)),
        direction: Direction::Download,
        local_path: local.to_path_buf(),
        remote_path: remote.into(),
        name: remote.trim_start_matches('/').into(),
        destination: "downloads".into(),
        bytes_total: size,
    }
}

fn upload_job(server: &TestServer, local: &Path, remote: &str, size: u64) -> Job {
    Job {
        direction: Direction::Upload,
        ..download_job(server, remote, local, size)
    }
}

async fn wait_for(engine: &TransferEngine, id: u64, status: TransferStatus) -> TransferInfo {
    let deadline = Instant::now() + Duration::from_secs(30);
    loop {
        let info = engine
            .snapshot()
            .into_iter()
            .find(|info| info.id == id)
            .expect("transfer exists");
        if info.status == status {
            return info;
        }
        assert!(
            Instant::now() < deadline,
            "transfer {id} stayed {:?}, wanted {status:?}",
            info.status
        );
        tokio::time::sleep(Duration::from_millis(25)).await;
    }
}

#[tokio::test]
async fn uploads_and_downloads_through_the_queue() {
    let server = TestServer::start(ServerOptions::default());
    let work = tempfile::tempdir().expect("tempdir");
    let content = sample(400_000);
    let source = work.path().join("up.bin");
    std::fs::write(&source, &content).expect("write");
    server.write_file("down.bin", &content);
    let (engine, sink) = engine(2);

    let ids = engine.enqueue(vec![
        upload_job(&server, &source, "/up.bin", content.len() as u64),
        download_job(
            &server,
            "/down.bin",
            &work.path().join("down.bin"),
            content.len() as u64,
        ),
    ]);
    for id in &ids {
        let done = wait_for(&engine, *id, TransferStatus::Done).await;
        assert_eq!(done.bytes_done, content.len() as u64);
    }

    assert_eq!(
        std::fs::read(server.root.path().join("up.bin")).expect("read"),
        content
    );
    assert_eq!(
        std::fs::read(work.path().join("down.bin")).expect("read"),
        content
    );
    assert!(!work.path().join("down.bin.part").exists());
    assert!(sink
        .updates
        .lock()
        .expect("lock")
        .iter()
        .any(|info| info.status == TransferStatus::Active));
}

#[tokio::test]
async fn never_runs_more_transfers_than_the_limit() {
    let server = TestServer::start(ServerOptions {
        throttle_kb_per_second: Some(400),
        ..ServerOptions::default()
    });
    let work = tempfile::tempdir().expect("tempdir");
    let mut jobs = Vec::new();
    for index in 0..4 {
        let name = format!("f{index}.bin");
        server.write_file(&name, &sample(300_000));
        jobs.push(download_job(
            &server,
            &format!("/{name}"),
            &work.path().join(&name),
            300_000,
        ));
    }
    let (engine, _sink) = engine(2);

    let ids = engine.enqueue(jobs);
    let mut most_active = 0;
    let deadline = Instant::now() + Duration::from_secs(40);
    while Instant::now() < deadline {
        let snapshot = engine.snapshot();
        let active = snapshot
            .iter()
            .filter(|info| info.status == TransferStatus::Active)
            .count();
        most_active = most_active.max(active);
        if snapshot
            .iter()
            .all(|info| info.status == TransferStatus::Done)
        {
            break;
        }
        tokio::time::sleep(Duration::from_millis(20)).await;
    }

    assert_eq!(most_active, 2);
    for id in ids {
        wait_for(&engine, id, TransferStatus::Done).await;
    }
}

#[tokio::test]
async fn pausing_keeps_the_partial_file_and_resuming_finishes_it() {
    let server = TestServer::start(ServerOptions {
        throttle_kb_per_second: Some(300),
        ..ServerOptions::default()
    });
    let content = sample(1_200_000);
    server.write_file("big.bin", &content);
    let work = tempfile::tempdir().expect("tempdir");
    let target = work.path().join("big.bin");
    let (engine, _sink) = engine(2);
    let id = engine.enqueue(vec![download_job(
        &server,
        "/big.bin",
        &target,
        content.len() as u64,
    )])[0];

    tokio::time::sleep(Duration::from_millis(1200)).await;
    engine.pause(id);
    let paused = wait_for(&engine, id, TransferStatus::Paused).await;
    assert!(paused.bytes_done > 0 && paused.bytes_done < content.len() as u64);
    let part = work.path().join("big.bin.part");
    assert!(part.exists());
    assert!(!target.exists());

    engine.resume(id);
    wait_for(&engine, id, TransferStatus::Done).await;

    assert_eq!(std::fs::read(&target).expect("read"), content);
    assert!(!part.exists());
}

#[tokio::test]
async fn cancelling_removes_the_partial_download() {
    let server = TestServer::start(ServerOptions {
        throttle_kb_per_second: Some(300),
        ..ServerOptions::default()
    });
    server.write_file("big.bin", &sample(1_200_000));
    let work = tempfile::tempdir().expect("tempdir");
    let target = work.path().join("big.bin");
    let (engine, _sink) = engine(2);
    let id = engine.enqueue(vec![download_job(&server, "/big.bin", &target, 1_200_000)])[0];

    tokio::time::sleep(Duration::from_millis(800)).await;
    engine.cancel(id);
    wait_for(&engine, id, TransferStatus::Cancelled).await;

    assert!(!target.exists());
    assert!(!work.path().join("big.bin.part").exists());
}

#[tokio::test]
async fn a_failed_transfer_reports_why_and_can_be_retried() {
    let server = TestServer::start(ServerOptions::default());
    let work = tempfile::tempdir().expect("tempdir");
    let target = work.path().join("late.txt");
    let (engine, _sink) = engine(2);
    let id = engine.enqueue(vec![download_job(&server, "/late.txt", &target, 5)])[0];

    let failed = wait_for(&engine, id, TransferStatus::Failed).await;
    assert!(failed.error.is_some());

    server.write_file("late.txt", b"hello");
    engine.retry(id);
    wait_for(&engine, id, TransferStatus::Done).await;

    assert_eq!(std::fs::read(&target).expect("read"), b"hello");
}

#[tokio::test]
async fn reports_progress_while_transferring() {
    let server = TestServer::start(ServerOptions {
        throttle_kb_per_second: Some(400),
        ..ServerOptions::default()
    });
    server.write_file("p.bin", &sample(1_500_000));
    let work = tempfile::tempdir().expect("tempdir");
    let (engine, sink) = engine(1);
    let id = engine.enqueue(vec![download_job(
        &server,
        "/p.bin",
        &work.path().join("p.bin"),
        1_500_000,
    )])[0];

    wait_for(&engine, id, TransferStatus::Done).await;

    let progress = sink.progress.lock().expect("lock");
    assert!(progress.len() >= 3, "got {} updates", progress.len());
    assert!(progress.iter().any(|update| update.bytes_per_second > 0));
    assert!(progress
        .windows(2)
        .all(|pair| pair[0].bytes_done <= pair[1].bytes_done));
}

#[tokio::test]
async fn backs_off_when_the_server_limits_connections() {
    let server = TestServer::start(ServerOptions {
        max_connections: Some(3),
        throttle_kb_per_second: Some(600),
        ..ServerOptions::default()
    });
    let work = tempfile::tempdir().expect("tempdir");
    let mut jobs = Vec::new();
    for index in 0..3 {
        let name = format!("c{index}.bin");
        server.write_file(&name, &sample(200_000));
        jobs.push(download_job(
            &server,
            &format!("/{name}"),
            &work.path().join(&name),
            200_000,
        ));
    }
    let (engine, _sink) = engine(3);

    let ids = engine.enqueue(jobs);
    for id in ids {
        wait_for(&engine, id, TransferStatus::Done).await;
    }

    assert!(engine.concurrency() < 3);
}

#[tokio::test]
async fn a_saved_download_continues_from_its_partial_file() {
    let server = TestServer::start(ServerOptions::default());
    let content = sample(200_000);
    server.write_file("big.bin", &content);
    let work = tempfile::tempdir().expect("tempdir");
    let local = work.path().join("big.bin");
    std::fs::write(work.path().join("big.bin.part"), &content[..60_000]).expect("part");
    let (engine, _sink) = engine(1);

    let ids = engine.enqueue_saved(vec![download_job(&server, "/big.bin", &local, 200_000)]);
    wait_for(&engine, ids[0], TransferStatus::Done).await;

    assert_eq!(std::fs::read(&local).expect("read"), content);
    assert!(engine.unfinished().is_empty());
}

#[tokio::test]
async fn unfinished_lists_what_has_not_completed() {
    let server = TestServer::start(ServerOptions::default());
    let work = tempfile::tempdir().expect("tempdir");
    let (engine, _sink) = engine(1);
    engine.pause_all();
    let ids = engine.enqueue(vec![download_job(
        &server,
        "/missing.bin",
        &work.path().join("missing.bin"),
        10,
    )]);
    engine.pause(ids[0]);

    let saved = engine.unfinished();

    assert_eq!(saved.len(), 1);
    assert_eq!(saved[0].remote_path, "/missing.bin");
    assert_eq!(saved[0].server_id, "test-server");
}

#[tokio::test]
async fn a_saved_edit_is_uploaded_once() {
    let server = TestServer::start(ServerOptions::default());
    server.write_file("page.txt", b"old");
    let work = tempfile::tempdir().expect("tempdir");
    let local = work.path().join("page.txt");
    std::fs::write(&local, b"old").expect("write");
    let (engine, _sink) = engine(1);
    let job = download_job(&server, "/page.txt", &local, 3);
    let job = Job {
        direction: Direction::Upload,
        ..job
    };
    let watcher = tokio::spawn(ftp_client_lib::edit::upload_when_saved(
        engine.clone(),
        job,
        Duration::from_millis(50),
        Duration::from_secs(5),
    ));

    tokio::time::sleep(Duration::from_millis(200)).await;
    std::fs::write(&local, b"new text").expect("edit");
    let deadline = Instant::now() + Duration::from_secs(10);
    while std::fs::read(server.root.path().join("page.txt")).expect("read") != b"new text" {
        assert!(Instant::now() < deadline, "the edit was not uploaded");
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    watcher.abort();

    assert_eq!(engine.snapshot().len(), 1);
}
