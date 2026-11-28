mod common;

use std::sync::Arc;
use std::time::{Duration, Instant};

use common::{ServerOptions, TestServer};
use ftp_client_lib::console::{execute, ConsoleContext, ConsoleOutput};
use ftp_client_lib::ftp::session::{ConnectParams, FtpSession};
use ftp_client_lib::servers::model::Encryption;
use ftp_client_lib::transfers::engine::TransferEngine;
use ftp_client_lib::transfers::model::{EventSink, ProgressUpdate, TransferInfo, TransferStatus};

struct Silent;

impl EventSink for Silent {
    fn updated(&self, _info: &TransferInfo) {}
    fn progress(&self, _updates: &[ProgressUpdate]) {}
}

struct Setup {
    server: TestServer,
    session: FtpSession,
    params: Arc<ConnectParams>,
    engine: TransferEngine,
    local: tempfile::TempDir,
}

async fn setup() -> Setup {
    let server = TestServer::start(ServerOptions::default());
    let params = Arc::new(server.params(Encryption::Plain));
    let session = FtpSession::connect((*params).clone())
        .await
        .expect("connect");
    Setup {
        server,
        session,
        params,
        engine: TransferEngine::new(Arc::new(Silent), 2),
        local: tempfile::tempdir().expect("tempdir"),
    }
}

async fn run(setup: &mut Setup, input: &str) -> ConsoleOutput {
    let mut context = ConsoleContext {
        session: &mut setup.session,
        params: &setup.params,
        engine: &setup.engine,
        session_id: "s",
        local_folder: setup.local.path(),
    };
    execute(&mut context, input).await
}

fn text(output: &ConsoleOutput) -> String {
    output
        .lines
        .iter()
        .map(|line| line.text.as_str())
        .collect::<Vec<_>>()
        .join("\n")
}

async fn wait_until_done(engine: &TransferEngine) {
    let deadline = Instant::now() + Duration::from_secs(20);
    while Instant::now() < deadline {
        let transfers = engine.snapshot();
        if !transfers.is_empty() && transfers.iter().all(|t| t.status == TransferStatus::Done) {
            return;
        }
        tokio::time::sleep(Duration::from_millis(25)).await;
    }
    panic!("transfers did not finish");
}

#[tokio::test]
async fn pwd_cd_and_ls_show_server_replies_and_listings() {
    let mut s = setup().await;
    s.server.write_file("site/index.html", b"<html>");
    s.server.write_file("site/notes.txt", b"hello");

    let pwd = run(&mut s, "pwd").await;
    assert!(text(&pwd).starts_with("257"), "{}", text(&pwd));

    let cd = run(&mut s, "cd site").await;
    assert!(text(&cd).starts_with("250"), "{}", text(&cd));

    let listing = run(&mut s, "ls").await;
    let shown = text(&listing);
    assert!(
        shown.contains("index.html") && shown.contains("notes.txt"),
        "{shown}"
    );
    assert!(shown.contains("file"), "{shown}");

    let pwd_again = run(&mut s, "pwd").await;
    assert!(text(&pwd_again).contains("/site"), "{}", text(&pwd_again));
}

#[tokio::test]
async fn ls_of_a_path_does_not_change_the_folder() {
    let mut s = setup().await;
    s.server.write_file("a/x.txt", b"x");

    let listing = run(&mut s, "ls a").await;
    assert!(text(&listing).contains("x.txt"));

    let pwd = run(&mut s, "pwd").await;
    assert!(text(&pwd).contains("\"/\""), "{}", text(&pwd));
}

#[tokio::test]
async fn mkdir_rmdir_rm_and_mv_change_the_server() {
    let mut s = setup().await;
    s.server.write_file("old.txt", b"o");
    s.server.write_file("gone.txt", b"g");

    run(&mut s, "mkdir made").await;
    assert!(s.server.root.path().join("made").is_dir());
    run(&mut s, "rmdir made").await;
    assert!(!s.server.root.path().join("made").exists());
    run(&mut s, "rm gone.txt").await;
    assert!(!s.server.root.path().join("gone.txt").exists());
    let moved = run(&mut s, "mv old.txt new.txt").await;
    assert!(text(&moved).contains("250"), "{}", text(&moved));
    assert!(s.server.root.path().join("new.txt").exists());
}

#[tokio::test]
async fn server_errors_are_shown_as_warnings() {
    let mut s = setup().await;
    let output = run(&mut s, "cd missing").await;
    assert!(text(&output).starts_with("550"), "{}", text(&output));
    assert_eq!(
        serde_json::to_value(&output.lines[0]).expect("json")["tone"],
        "warning"
    );
}

#[tokio::test]
async fn quote_sends_raw_commands_and_masks_passwords_in_the_echo() {
    let mut s = setup().await;

    let noop = run(&mut s, "quote NOOP").await;
    assert!(text(&noop).starts_with("200"), "{}", text(&noop));

    let relogin = run(&mut s, "quote PASS wrong-secret").await;
    assert_eq!(relogin.echo, "quote PASS ****");
    assert!(!text(&relogin).contains("wrong-secret"));
}

#[tokio::test]
async fn quote_refuses_data_and_encryption_commands() {
    let mut s = setup().await;
    for raw in ["quote LIST", "quote PASV", "quote AUTH TLS", "quote CCC"] {
        let output = run(&mut s, raw).await;
        assert!(
            text(&output).contains("Use ls, get or put"),
            "{raw}: {}",
            text(&output)
        );
    }
    let still_works = run(&mut s, "pwd").await;
    assert!(text(&still_works).starts_with("257"));
}

#[tokio::test]
async fn a_second_command_cannot_be_smuggled_into_a_quoted_line() {
    let mut s = setup().await;
    s.server.write_file("keep.txt", b"k");

    let output = run(&mut s, "quote NOOP\r\nDELE keep.txt").await;

    assert!(!text(&output).starts_with("200"));
    assert!(s.server.root.path().join("keep.txt").exists());
}

#[tokio::test]
async fn unknown_commands_and_missing_arguments_explain_themselves() {
    let mut s = setup().await;
    assert!(text(&run(&mut s, "frobnicate").await).contains("Unknown command"));
    assert!(text(&run(&mut s, "cd").await).starts_with("Usage: cd"));
    assert!(text(&run(&mut s, "help").await).contains("quote <command>"));
}

#[tokio::test]
async fn get_and_put_queue_transfers_that_finish() {
    let mut s = setup().await;
    s.server.write_file("remote.txt", b"from the server");
    std::fs::write(s.local.path().join("local.txt"), b"from here").expect("write");

    let get = run(&mut s, "get remote.txt").await;
    assert!(text(&get).contains("Queued download"), "{}", text(&get));
    let put = run(&mut s, "put local.txt").await;
    assert!(text(&put).contains("Queued upload"), "{}", text(&put));
    wait_until_done(&s.engine).await;

    assert_eq!(
        std::fs::read(s.local.path().join("remote.txt")).expect("read"),
        b"from the server"
    );
    assert_eq!(
        std::fs::read(s.server.root.path().join("local.txt")).expect("read"),
        b"from here"
    );
}

#[tokio::test]
async fn get_and_put_do_not_overwrite_and_report_missing_files() {
    let mut s = setup().await;
    s.server.write_file("both.txt", b"remote");
    std::fs::write(s.local.path().join("both.txt"), b"local").expect("write");

    let get = run(&mut s, "get both.txt").await;
    assert!(text(&get).contains("already exists"), "{}", text(&get));
    let put = run(&mut s, "put both.txt").await;
    assert!(text(&put).contains("already exists"), "{}", text(&put));
    let missing = run(&mut s, "get nothing.txt").await;
    assert!(text(&missing).contains("not found"), "{}", text(&missing));

    assert_eq!(
        std::fs::read(s.local.path().join("both.txt")).expect("read"),
        b"local"
    );
    assert!(s.engine.snapshot().is_empty());
}

#[tokio::test]
async fn get_refuses_a_local_name_that_would_leave_the_folder() {
    let mut s = setup().await;
    s.server.write_file("data.txt", b"d");

    let output = run(&mut s, "get data.txt ../escaped.txt").await;

    assert!(
        text(&output).contains("outside the chosen folder"),
        "{}",
        text(&output)
    );
    assert!(!s.local.path().join("..").join("escaped.txt").exists());
}
