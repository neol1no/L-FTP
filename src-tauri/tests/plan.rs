mod common;

use std::sync::Arc;

use common::{ServerOptions, TestServer};
use ftp_client_lib::ftp::session::FtpSession;
use ftp_client_lib::servers::model::Encryption;
use ftp_client_lib::transfers::model::Direction;
use ftp_client_lib::transfers::plan::{
    plan_download, plan_upload, prepare_jobs, EntrySpec, Plan, Resolution,
};

fn folder(name: &str) -> EntrySpec {
    EntrySpec {
        name: name.into(),
        is_directory: true,
        size: None,
    }
}

fn file(name: &str, size: u64) -> EntrySpec {
    EntrySpec {
        name: name.into(),
        is_directory: false,
        size: Some(size),
    }
}

async fn session(server: &TestServer) -> FtpSession {
    FtpSession::connect(server.params(Encryption::Plain))
        .await
        .expect("connect")
}

fn relative_names(items: &[ftp_client_lib::transfers::plan::PlanItem]) -> Vec<String> {
    let mut names: Vec<String> = items.iter().map(|item| item.display_name()).collect();
    names.sort();
    names
}

#[tokio::test]
async fn plans_a_folder_download_with_nested_files() {
    let server = TestServer::start(ServerOptions::default());
    server.write_file("site/index.html", b"<html>");
    server.write_file("site/css/style.css", b"body{}");
    server.write_file("site/css/deep/x.css", b"x");
    let work = tempfile::tempdir().expect("tempdir");
    let mut session = session(&server).await;

    let (items, folders) = plan_download(&mut session, "/", work.path(), &[folder("site")])
        .await
        .expect("plan");

    assert_eq!(
        relative_names(&items),
        [
            "site/css/deep/x.css",
            "site/css/style.css",
            "site/index.html"
        ]
    );
    assert_eq!(folders.len(), 3);
    assert!(items.iter().all(|item| item.existing_size.is_none()));
    assert!(items
        .iter()
        .all(|item| item.local_path.starts_with(work.path())));
}

#[tokio::test]
async fn plans_a_folder_upload() {
    let server = TestServer::start(ServerOptions::default());
    let work = tempfile::tempdir().expect("tempdir");
    let source = work.path().join("project");
    std::fs::create_dir_all(source.join("src")).expect("mkdir");
    std::fs::write(source.join("a.txt"), b"a").expect("write");
    std::fs::write(source.join("src").join("b.txt"), b"bb").expect("write");
    let mut session = session(&server).await;

    let (items, remote_folders) = plan_upload(&mut session, work.path(), "/", &[folder("project")])
        .await
        .expect("plan");

    assert_eq!(
        relative_names(&items),
        ["project/a.txt", "project/src/b.txt"]
    );
    assert_eq!(remote_folders, ["/project", "/project/src"]);
    assert_eq!(items.iter().map(|item| item.size).sum::<u64>(), 3);
}

#[tokio::test]
async fn finds_conflicts_for_existing_files_on_both_sides() {
    let server = TestServer::start(ServerOptions::default());
    server.write_file("a.txt", b"remote-a");
    server.write_file("b.txt", b"remote-b");
    let work = tempfile::tempdir().expect("tempdir");
    std::fs::write(work.path().join("a.txt"), b"local").expect("write");
    let mut session = session(&server).await;

    let (downloads, _) = plan_download(
        &mut session,
        "/",
        work.path(),
        &[file("a.txt", 8), file("b.txt", 8)],
    )
    .await
    .expect("plan");
    let a = downloads
        .iter()
        .find(|i| i.display_name() == "a.txt")
        .expect("a");
    let b = downloads
        .iter()
        .find(|i| i.display_name() == "b.txt")
        .expect("b");
    assert_eq!(a.existing_size, Some(5));
    assert_eq!(b.existing_size, None);

    let (uploads, _) = plan_upload(&mut session, work.path(), "/", &[file("a.txt", 5)])
        .await
        .expect("plan");
    assert_eq!(uploads[0].existing_size, Some(8));
}

#[tokio::test]
async fn refuses_to_plan_a_download_through_a_link() {
    let server = TestServer::start(ServerOptions::default());
    server.write_file("data.txt", b"x");
    let work = tempfile::tempdir().expect("tempdir");
    let outside = tempfile::tempdir().expect("tempdir");
    let link = work.path().join("data.txt");
    #[cfg(windows)]
    let created = std::os::windows::fs::symlink_file(outside.path().join("target.txt"), &link);
    #[cfg(not(windows))]
    let created = std::os::unix::fs::symlink(outside.path().join("target.txt"), &link);
    if created.is_err() {
        eprintln!("skipped: cannot create a symlink on this machine");
        return;
    }
    let mut session = session(&server).await;

    let result = plan_download(&mut session, "/", work.path(), &[file("data.txt", 1)]).await;

    assert!(result.is_err());
}

#[tokio::test]
async fn rejects_a_download_whose_name_would_escape_the_folder() {
    let server = TestServer::start(ServerOptions::default());
    let work = tempfile::tempdir().expect("tempdir");
    let mut session = session(&server).await;

    for name in ["../escape.txt", "sub/../../x", "CON", "bad:name"] {
        let result = plan_download(&mut session, "/", work.path(), &[file(name, 1)]).await;
        assert!(result.is_err(), "{name}");
    }
}

#[tokio::test]
async fn preparing_a_download_creates_folders_and_renames_conflicts() {
    let server = TestServer::start(ServerOptions::default());
    server.write_file("site/a.txt", b"remote");
    server.write_file("site/b.txt", b"remote");
    let work = tempfile::tempdir().expect("tempdir");
    std::fs::create_dir_all(work.path().join("site")).expect("mkdir");
    std::fs::write(work.path().join("site").join("a.txt"), b"local").expect("write");
    let mut ftp = session(&server).await;
    let (items, local_dirs) = plan_download(&mut ftp, "/", work.path(), &[folder("site")])
        .await
        .expect("plan");
    let plan = Plan {
        session_id: "s".into(),
        direction: Direction::Download,
        params: Arc::new(server.params(Encryption::Plain)),
        local_dirs,
        remote_dirs: vec![],
        items,
    };
    assert_eq!(plan.conflicts().len(), 1);

    let jobs = prepare_jobs(&plan, &[Resolution::Rename])
        .await
        .expect("prepare");

    let mut names: Vec<String> = jobs.iter().map(|job| job.name.clone()).collect();
    names.sort();
    assert_eq!(names, ["site/a (1).txt", "site/b.txt"]);
    assert!(jobs.iter().all(|job| job.destination == "site"));
    assert_eq!(
        std::fs::read(work.path().join("site").join("a.txt")).expect("read"),
        b"local"
    );
}

#[tokio::test]
async fn preparing_an_upload_creates_remote_folders_and_skips_on_request() {
    let server = TestServer::start(ServerOptions::default());
    server.write_file("project/a.txt", b"remote");
    let work = tempfile::tempdir().expect("tempdir");
    let source = work.path().join("project");
    std::fs::create_dir_all(source.join("src")).expect("mkdir");
    std::fs::write(source.join("a.txt"), b"local").expect("write");
    std::fs::write(source.join("src").join("b.txt"), b"b").expect("write");
    let mut ftp = session(&server).await;
    let (items, remote_dirs) = plan_upload(&mut ftp, work.path(), "/", &[folder("project")])
        .await
        .expect("plan");
    let plan = Plan {
        session_id: "s".into(),
        direction: Direction::Upload,
        params: Arc::new(server.params(Encryption::Plain)),
        local_dirs: vec![],
        remote_dirs,
        items,
    };

    let jobs = prepare_jobs(&plan, &[Resolution::Skip])
        .await
        .expect("prepare");

    let names: Vec<&str> = jobs.iter().map(|job| job.name.as_str()).collect();
    assert_eq!(names, ["project/src/b.txt"]);
    assert!(server.root.path().join("project").join("src").is_dir());
    assert_eq!(jobs[0].destination, "src");
}
