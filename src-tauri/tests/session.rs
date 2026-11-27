mod common;

use common::{ServerOptions, TestServer};
use ftp_client_lib::error::AppError;
use ftp_client_lib::ftp::session::FtpSession;
use ftp_client_lib::servers::model::Encryption;

fn names(directory: &ftp_client_lib::ftp::session::Directory) -> Vec<String> {
    directory
        .listing
        .entries
        .iter()
        .map(|entry| entry.name.clone())
        .collect()
}

fn populate(server: &TestServer) {
    server.write_file("index.html", b"<html></html>");
    server.write_file("assets/logo.png", b"png");
    server.write_file("notes.txt", b"hello");
}

#[tokio::test]
async fn lists_a_folder_over_plain_ftp() {
    let server = TestServer::start(ServerOptions::default());
    populate(&server);

    let mut session = FtpSession::connect(server.params(Encryption::Plain))
        .await
        .expect("connect");
    let directory = session.list_directory(None).await.expect("list");

    let mut found = names(&directory);
    found.sort();
    assert_eq!(found, ["assets", "index.html", "notes.txt"]);
    let index = directory
        .listing
        .entries
        .iter()
        .find(|entry| entry.name == "index.html")
        .expect("index.html");
    assert_eq!(index.size, Some(13));
    assert!(!index.is_directory);
    assert!(directory.listing.entries.iter().any(|e| e.is_directory));
}

#[tokio::test]
async fn falls_back_to_list_when_mlsd_is_missing() {
    let server = TestServer::start(ServerOptions {
        no_mlsd: true,
        ..ServerOptions::default()
    });
    populate(&server);

    let mut session = FtpSession::connect(server.params(Encryption::Plain))
        .await
        .expect("connect");
    let directory = session.list_directory(None).await.expect("list");

    assert_eq!(directory.listing.entries.len(), 3);
    assert_eq!(directory.listing.skipped, 0);
}

#[tokio::test]
async fn moves_into_a_subfolder_and_keeps_position_when_the_move_fails() {
    let server = TestServer::start(ServerOptions::default());
    populate(&server);
    let mut session = FtpSession::connect(server.params(Encryption::Plain))
        .await
        .expect("connect");

    let inside = session.list_directory(Some("assets")).await.expect("list");
    assert_eq!(inside.path, "/assets");
    assert_eq!(names(&inside), ["logo.png"]);

    let missing = session.list_directory(Some("does-not-exist")).await;
    assert!(missing.is_err());
    assert_eq!(session.working_directory().await.expect("pwd"), "/assets");
}

#[tokio::test]
async fn starts_in_the_configured_folder() {
    let server = TestServer::start(ServerOptions::default());
    populate(&server);
    let mut params = server.params(Encryption::Plain);
    params.start_folder = "/assets".into();

    let mut session = FtpSession::connect(params).await.expect("connect");

    assert_eq!(session.working_directory().await.expect("pwd"), "/assets");
}

#[tokio::test]
async fn a_missing_start_folder_falls_back_to_home() {
    let server = TestServer::start(ServerOptions::default());
    let mut params = server.params(Encryption::Plain);
    params.start_folder = "/nowhere".into();

    let mut session = FtpSession::connect(params).await.expect("connect");

    assert_eq!(session.working_directory().await.expect("pwd"), "/");
}

#[tokio::test]
async fn measures_latency_with_noop() {
    let server = TestServer::start(ServerOptions::default());
    let mut session = FtpSession::connect(server.params(Encryption::Plain))
        .await
        .expect("connect");
    let latency = session.ping().await.expect("ping");
    assert!(latency.as_secs() < 5);
}

#[tokio::test]
async fn reports_a_wrong_password() {
    let server = TestServer::start(ServerOptions::default());
    let mut params = server.params(Encryption::Plain);
    params.password = "wrong".into();

    let result = FtpSession::connect(params).await;

    assert!(matches!(result, Err(AppError::LoginFailed)));
}

#[tokio::test]
async fn reports_an_unreachable_server() {
    let server = TestServer::start(ServerOptions::default());
    let mut params = server.params(Encryption::Plain);
    let closed_port = server.port;
    drop(server);
    params.port = closed_port;

    let result = FtpSession::connect(params).await;

    assert!(matches!(result, Err(AppError::Unreachable { .. })));
}

#[tokio::test]
async fn refuses_ftps_when_the_server_has_no_tls() {
    let server = TestServer::start(ServerOptions::default());

    let result = FtpSession::connect(server.params(Encryption::Ftps)).await;

    assert!(matches!(result, Err(AppError::EncryptionUnsupported)));
}

#[tokio::test]
async fn an_untrusted_certificate_stops_the_connection_and_is_reported() {
    let server = TestServer::start(ServerOptions {
        tls: true,
        ..ServerOptions::default()
    });

    let result = FtpSession::connect(server.params(Encryption::Ftps)).await;

    match result {
        Err(AppError::UntrustedCertificate(info)) => {
            assert_eq!(info.fingerprint_sha256, server.fingerprint);
            assert_eq!(info.port, server.port);
            assert!(info.expires_at > 0);
        }
        other => panic!("expected an untrusted certificate, got {:?}", other.err()),
    }
}

#[tokio::test]
async fn a_pinned_certificate_allows_ftps_listing_over_tls() {
    let server = TestServer::start(ServerOptions {
        tls: true,
        ..ServerOptions::default()
    });
    populate(&server);
    let mut params = server.params(Encryption::Ftps);
    params.pinned_fingerprint = Some(server.fingerprint.clone());

    let mut session = FtpSession::connect(params).await.expect("connect");
    let directory = session.list_directory(None).await.expect("list");

    assert_eq!(directory.listing.entries.len(), 3);
}

#[tokio::test]
async fn a_changed_certificate_is_not_accepted_with_an_old_pin() {
    let server = TestServer::start(ServerOptions {
        tls: true,
        ..ServerOptions::default()
    });
    let mut params = server.params(Encryption::Ftps);
    params.pinned_fingerprint = Some("00:11:22".into());

    let result = FtpSession::connect(params).await;

    assert!(matches!(result, Err(AppError::UntrustedCertificate(_))));
}

#[tokio::test]
async fn plain_ftp_to_a_tls_only_server_is_refused_by_the_server() {
    let server = TestServer::start(ServerOptions {
        tls: true,
        ..ServerOptions::default()
    });

    let result = FtpSession::connect(server.params(Encryption::Plain)).await;

    assert!(result.is_err());
}
