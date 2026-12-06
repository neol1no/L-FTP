use crate::common::{ServerOptions, TestServer};
use ftp_client_lib::file_ops::{create_remote_folder, delete_remote, rename_remote};
use ftp_client_lib::ftp::session::FtpSession;
use ftp_client_lib::servers::model::Encryption;
use ftp_client_lib::transfers::plan::EntrySpec;

async fn session(server: &TestServer) -> FtpSession {
    FtpSession::connect(server.params(Encryption::Plain))
        .await
        .expect("connect")
}

fn spec(name: &str, is_directory: bool) -> EntrySpec {
    EntrySpec {
        name: name.into(),
        is_directory,
        size: None,
    }
}

#[tokio::test]
async fn creates_a_folder_on_the_server() {
    let server = TestServer::start(ServerOptions::default());
    let mut ftp = session(&server).await;

    let path = create_remote_folder(&mut ftp, "/", "new folder")
        .await
        .expect("create");

    assert_eq!(path, "/new folder");
    assert!(server.root.path().join("new folder").is_dir());
}

#[tokio::test]
async fn refuses_unsafe_names_for_new_folders() {
    let server = TestServer::start(ServerOptions::default());
    let mut ftp = session(&server).await;

    for name in ["../up", "a/b", "x\r\nDELE y", ""] {
        assert!(
            create_remote_folder(&mut ftp, "/", name).await.is_err(),
            "{name:?}"
        );
    }
}

#[tokio::test]
async fn renames_a_file_and_refuses_to_replace_another() {
    let server = TestServer::start(ServerOptions::default());
    server.write_file("a.txt", b"a");
    server.write_file("b.txt", b"b");
    let mut ftp = session(&server).await;

    assert!(rename_remote(&mut ftp, "/a.txt", "b.txt").await.is_err());
    assert_eq!(
        std::fs::read(server.root.path().join("b.txt")).expect("read"),
        b"b"
    );

    let target = rename_remote(&mut ftp, "/a.txt", "c.txt")
        .await
        .expect("rename");

    assert_eq!(target, "/c.txt");
    assert!(server.root.path().join("c.txt").exists());
    assert!(!server.root.path().join("a.txt").exists());
}

#[tokio::test]
async fn deletes_files_and_nested_folders() {
    let server = TestServer::start(ServerOptions::default());
    server.write_file("keep.txt", b"k");
    server.write_file("gone.txt", b"g");
    server.write_file("tree/a.txt", b"a");
    server.write_file("tree/deep/b.txt", b"b");
    let mut ftp = session(&server).await;

    delete_remote(
        &mut ftp,
        "/",
        &[spec("gone.txt", false), spec("tree", true)],
    )
    .await
    .expect("delete");

    assert!(server.root.path().join("keep.txt").exists());
    assert!(!server.root.path().join("gone.txt").exists());
    assert!(!server.root.path().join("tree").exists());
}

#[tokio::test]
async fn refuses_to_delete_names_that_escape_the_folder() {
    let server = TestServer::start(ServerOptions::default());
    server.write_file("outside.txt", b"o");
    server.write_file("inner/x.txt", b"x");
    let mut ftp = session(&server).await;

    let result = delete_remote(&mut ftp, "/inner", &[spec("../outside.txt", false)]).await;

    assert!(result.is_err());
    assert!(server.root.path().join("outside.txt").exists());
}

#[tokio::test]
async fn reports_an_error_for_a_missing_file() {
    let server = TestServer::start(ServerOptions::default());
    let mut ftp = session(&server).await;

    let result = delete_remote(&mut ftp, "/", &[spec("missing.txt", false)]).await;

    assert!(result.is_err());
}

#[tokio::test]
async fn changes_permissions_with_site_chmod() {
    let server = TestServer::start(ServerOptions::default());
    server.write_file("locked.txt", b"data");
    let mut session = session(&server).await;

    session
        .change_mode("/locked.txt", 0o444)
        .await
        .expect("chmod");

    let metadata = std::fs::metadata(server.root.path().join("locked.txt")).expect("metadata");
    assert!(metadata.permissions().readonly());
}

#[tokio::test]
async fn refuses_a_mode_that_is_not_three_octal_digits() {
    let server = TestServer::start(ServerOptions::default());
    let mut session = session(&server).await;

    assert!(session.change_mode("/x", 0o1777).await.is_err());
}

#[tokio::test]
async fn searches_and_measures_a_remote_tree() {
    let server = TestServer::start(ServerOptions::default());
    server.write_file("top.log", b"12345");
    server.write_file("a/b/deep.log", b"123");
    server.write_file("a/b/keep.txt", b"12");
    let mut session = session(&server).await;

    let found = ftp_client_lib::search::search_remote(&mut session, "/", "*.log")
        .await
        .expect("search");
    let size = ftp_client_lib::search::size_remote(&mut session, "/")
        .await
        .expect("size");

    let mut names: Vec<_> = found.hits.iter().map(|hit| hit.name.as_str()).collect();
    names.sort_unstable();
    assert_eq!(names, ["deep.log", "top.log"]);
    assert_eq!((size.files, size.folders, size.bytes), (3, 2, 10));
}
