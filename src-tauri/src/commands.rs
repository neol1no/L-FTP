use std::sync::Arc;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::time::{interval, timeout};

use crate::error::AppError;
use crate::ftp::session::{ConnectParams, Directory, FtpSession};
use crate::local::{self, LocalDirectory};
use crate::places::{self, Place};
use crate::servers::keychain;
use crate::servers::model::{Encryption, ServerConfig, ServerInput};
use crate::state::{AppState, SessionHandle};

/// Used when the saved settings cannot be read.
const DEFAULT_KEEP_ALIVE: Duration = Duration::from_secs(60);
const OPERATION_TIMEOUT: Duration = Duration::from_secs(60);
const SHA256_FINGERPRINT_LENGTH: usize = 95;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedServer {
    #[serde(flatten)]
    config: ServerConfig,
    has_password: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectedSession {
    session_id: String,
    server_id: String,
    directory: Directory,
    latency_ms: Option<u64>,
    /// The server's greeting, for the console.
    welcome: Option<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct LatencyEvent {
    session_id: String,
    latency_ms: u64,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SessionClosedEvent {
    session_id: String,
    message: String,
}

fn saved_server(config: ServerConfig) -> Result<SavedServer, AppError> {
    let has_password = keychain::read_password(&config.id)?.is_some();
    Ok(SavedServer {
        config,
        has_password,
    })
}

#[tauri::command]
pub async fn list_servers(state: State<'_, AppState>) -> Result<Vec<SavedServer>, AppError> {
    state
        .servers
        .list()?
        .into_iter()
        .map(saved_server)
        .collect()
}

/// Saves a server. A password is only written when one is given, so editing
/// other fields keeps the stored password.
#[tauri::command]
pub async fn save_server(
    state: State<'_, AppState>,
    server: ServerInput,
    password: Option<String>,
) -> Result<SavedServer, AppError> {
    let config = state.servers.save(server)?;
    if let Some(password) = password.filter(|password| !password.is_empty()) {
        keychain::save_password(&config.id, &password)?;
    }
    saved_server(config)
}

#[tauri::command]
pub async fn delete_server(state: State<'_, AppState>, server_id: String) -> Result<(), AppError> {
    state.servers.delete(&server_id)?;
    keychain::delete_password(&server_id)
}

#[tauri::command]
pub async fn trust_certificate(
    state: State<'_, AppState>,
    host: String,
    port: u16,
    fingerprint: String,
) -> Result<(), AppError> {
    let looks_like_fingerprint = fingerprint.len() == SHA256_FINGERPRINT_LENGTH
        && fingerprint
            .chars()
            .all(|c| c.is_ascii_hexdigit() || c == ':');
    if !looks_like_fingerprint {
        return Err(AppError::InvalidInput(
            "That is not a SHA-256 fingerprint.".into(),
        ));
    }
    state
        .trust
        .trust(&host, port, &fingerprint.to_ascii_uppercase())
}

async fn with_timeout<T>(
    operation: impl std::future::Future<Output = Result<T, AppError>>,
) -> Result<T, AppError> {
    timeout(OPERATION_TIMEOUT, operation)
        .await
        .unwrap_or_else(|_| {
            Err(AppError::Network(
                "The server did not respond in time.".into(),
            ))
        })
}

fn resolve_password(server: &ServerConfig, supplied: Option<String>) -> Result<String, AppError> {
    match supplied {
        Some(password) => Ok(password),
        None => keychain::read_password(&server.id)?.ok_or_else(|| {
            AppError::InvalidInput(
                "No password is saved for this server. Enter it to connect.".into(),
            )
        }),
    }
}

#[tauri::command]
pub async fn connect(
    app: AppHandle,
    state: State<'_, AppState>,
    server_id: String,
    password: Option<String>,
) -> Result<ConnectedSession, AppError> {
    let server = state.servers.find(&server_id)?;
    if server.encryption == Encryption::Plain && !server.plain_ftp_confirmed {
        return Err(AppError::PlainFtpNotConfirmed);
    }
    let params = ConnectParams {
        server_id: server.id.clone(),
        key_path: server.key_path.clone(),
        proxy: state
            .settings
            .load()
            .ok()
            .map(|settings| settings.proxy)
            .filter(|_| server.encryption == Encryption::Sftp),
        pinned_fingerprint: state.trust.fingerprint(&server.host, server.port)?,
        password: resolve_password(&server, password)?,
        host: server.host.clone(),
        port: server.port,
        user: server.user.clone(),
        encryption: server.encryption,
        start_folder: server.start_folder.clone(),
    };

    let params = Arc::new(params);
    let mut session = FtpSession::connect((*params).clone()).await?;
    let latency = session.ping().await.ok();
    let directory = with_timeout(session.list_directory(None)).await?;
    let welcome = session.welcome().map(str::to_string);

    let handle = Arc::new(SessionHandle::new(session, params));
    let session_id = state.add_session(Arc::clone(&handle));
    let interval = state
        .settings
        .load()
        .map_or(DEFAULT_KEEP_ALIVE, |settings| {
            Duration::from_secs(u64::from(settings.keep_alive_seconds))
        });
    handle.set_keepalive(spawn_keepalive(app, session_id.clone(), interval));

    Ok(ConnectedSession {
        session_id,
        server_id,
        directory,
        latency_ms: latency.and_then(|elapsed| u64::try_from(elapsed.as_millis()).ok()),
        welcome,
    })
}

fn spawn_keepalive(
    app: AppHandle,
    session_id: String,
    period: Duration,
) -> tauri::async_runtime::JoinHandle<()> {
    tauri::async_runtime::spawn(async move {
        let mut ticker = interval(period);
        ticker.tick().await;
        loop {
            ticker.tick().await;
            let state = app.state::<AppState>();
            let Ok(handle) = state.session(&session_id) else {
                break;
            };
            let outcome = with_timeout(async { handle.session.lock().await.ping().await }).await;
            match outcome {
                Ok(elapsed) => {
                    let latency_ms = u64::try_from(elapsed.as_millis()).unwrap_or(u64::MAX);
                    let _ = app.emit(
                        "session-latency",
                        LatencyEvent {
                            session_id: session_id.clone(),
                            latency_ms,
                        },
                    );
                }
                Err(error) => {
                    state.remove_session(&session_id);
                    let _ = app.emit(
                        "session-closed",
                        SessionClosedEvent {
                            session_id: session_id.clone(),
                            message: error.to_string(),
                        },
                    );
                    break;
                }
            }
        }
    })
}

#[tauri::command]
pub async fn disconnect(state: State<'_, AppState>, session_id: String) -> Result<(), AppError> {
    if let Some(handle) = state.remove_session(&session_id) {
        handle.stop_keepalive();
        let _ = timeout(Duration::from_secs(5), async {
            handle.session.lock().await.disconnect().await;
        })
        .await;
    }
    Ok(())
}

#[tauri::command]
pub async fn list_remote(
    state: State<'_, AppState>,
    session_id: String,
    path: Option<String>,
) -> Result<Directory, AppError> {
    let handle = state.session(&session_id)?;
    with_timeout(async {
        handle
            .session
            .lock()
            .await
            .list_directory(path.as_deref())
            .await
    })
    .await
}

#[tauri::command]
pub async fn list_local(app: AppHandle, path: Option<String>) -> Result<LocalDirectory, AppError> {
    if path.as_deref().is_some_and(places::is_this_pc) {
        return Ok(local::list_drives());
    }
    let folder = match path {
        Some(path) => places::resolve_path(&path),
        None => app
            .path()
            .home_dir()
            .map_err(|error| AppError::Storage(error.to_string()))?,
    };
    tokio::task::spawn_blocking(move || local::list_directory(&folder))
        .await
        .map_err(|error| AppError::Storage(error.to_string()))?
}

/// The Explorer or Desktop folder under the pointer, for files dropped outside the window.
#[tauri::command]
pub async fn folder_under_cursor() -> Result<Option<String>, AppError> {
    let folder = tokio::task::spawn_blocking(crate::drop_target::folder_under_cursor)
        .await
        .map_err(|error| AppError::Network(error.to_string()))?;
    Ok(folder.map(|path| path.display().to_string()))
}

/// The shortcuts for the local file list: This PC, the user's folders and the drives.
#[tauri::command]
pub async fn list_places(app: AppHandle) -> Result<Vec<Place>, AppError> {
    let paths = app.path();
    let folders = places::KnownFolders {
        home: paths.home_dir().ok(),
        desktop: paths.desktop_dir().ok(),
        documents: paths.document_dir().ok(),
        downloads: paths.download_dir().ok(),
        pictures: paths.picture_dir().ok(),
        music: paths.audio_dir().ok(),
        videos: paths.video_dir().ok(),
    };
    tokio::task::spawn_blocking(move || places::build_places(folders, places::drive_roots()))
        .await
        .map_err(|error| AppError::Storage(error.to_string()))
}

/// Where FileZilla keeps its site list on this computer, if it is there.
#[tauri::command]
pub fn filezilla_sites_path() -> Option<String> {
    crate::servers::import::filezilla_default_path().map(|path| path.display().to_string())
}

/// Adds the sites from a FileZilla `sitemanager.xml`. Passwords are not read.
#[tauri::command]
pub async fn import_filezilla_sites(
    state: State<'_, AppState>,
    path: String,
) -> Result<crate::servers::import::ImportSummary, AppError> {
    crate::servers::import::import_filezilla(std::path::Path::new(&path), &state.servers)
}
