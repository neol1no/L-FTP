use std::path::{Path, PathBuf};

use tauri::State;

use crate::edit;
use crate::error::AppError;
use crate::file_ops::{self, LocalItem};
use crate::ftp::session::FtpSession;
use crate::search::{self, FolderSize, SearchResult};
use crate::state::AppState;
use crate::transfers::plan::EntrySpec;

async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, AppError> + Send + 'static,
) -> Result<T, AppError> {
    tokio::task::spawn_blocking(work)
        .await
        .map_err(|error| AppError::Storage(error.to_string()))?
}

#[tauri::command]
pub async fn local_create_folder(parent: String, name: String) -> Result<String, AppError> {
    blocking(move || {
        file_ops::create_local_folder(Path::new(&parent), &name).map(|p| p.display().to_string())
    })
    .await
}

#[tauri::command]
pub async fn local_rename(path: String, new_name: String) -> Result<String, AppError> {
    blocking(move || {
        file_ops::rename_local(Path::new(&path), &new_name).map(|p| p.display().to_string())
    })
    .await
}

/// Deletes the given local files and folders permanently.
#[tauri::command]
pub async fn local_delete(folder: String, names: Vec<String>) -> Result<(), AppError> {
    blocking(move || {
        for name in &names {
            let checked = file_ops::checked_name(name)?;
            file_ops::delete_local(&PathBuf::from(&folder).join(checked))?;
        }
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn describe_local_paths(paths: Vec<String>) -> Result<Vec<LocalItem>, AppError> {
    blocking(move || file_ops::describe_local_paths(&paths)).await
}

#[tauri::command]
pub async fn remote_create_folder(
    state: State<'_, AppState>,
    session_id: String,
    parent: String,
    name: String,
) -> Result<String, AppError> {
    let handle = state.session(&session_id)?;
    let mut session = handle.session.lock().await;
    file_ops::create_remote_folder(&mut session, &parent, &name).await
}

#[tauri::command]
pub async fn remote_rename(
    state: State<'_, AppState>,
    session_id: String,
    path: String,
    new_name: String,
) -> Result<String, AppError> {
    let handle = state.session(&session_id)?;
    let mut session = handle.session.lock().await;
    file_ops::rename_remote(&mut session, &path, &new_name).await
}

#[tauri::command]
pub async fn remote_chmod(
    state: State<'_, AppState>,
    session_id: String,
    paths: Vec<String>,
    mode: u16,
) -> Result<(), AppError> {
    let handle = state.session(&session_id)?;
    let mut session = handle.session.lock().await;
    for path in &paths {
        session.change_mode(path, mode).await?;
    }
    Ok(())
}

/// Deletes on a separate connection, because walking folders moves the
/// working directory and the browsing session must stay where it is.
#[tauri::command]
pub async fn remote_delete(
    state: State<'_, AppState>,
    session_id: String,
    folder: String,
    entries: Vec<EntrySpec>,
) -> Result<(), AppError> {
    let params = state.session(&session_id)?.params.clone();
    let mut session = FtpSession::connect((*params).clone()).await?;
    let result = file_ops::delete_remote(&mut session, &folder, &entries).await;
    session.disconnect().await;
    result
}

#[tauri::command]
pub async fn local_search(root: String, pattern: String) -> Result<SearchResult, AppError> {
    blocking(move || search::search_local(&root, &pattern)).await
}

#[tauri::command]
pub async fn local_folder_size(path: String) -> Result<FolderSize, AppError> {
    blocking(move || search::size_local(&path)).await
}

/// Searches and measures on a separate connection, because a big tree takes
/// a while and browsing must stay usable meanwhile.
#[tauri::command]
pub async fn remote_search(
    state: State<'_, AppState>,
    session_id: String,
    root: String,
    pattern: String,
) -> Result<SearchResult, AppError> {
    let params = state.session(&session_id)?.params.clone();
    let mut session = FtpSession::connect((*params).clone()).await?;
    let result = search::search_remote(&mut session, &root, &pattern).await;
    session.disconnect().await;
    result
}

#[tauri::command]
pub async fn remote_folder_size(
    state: State<'_, AppState>,
    session_id: String,
    path: String,
) -> Result<FolderSize, AppError> {
    let params = state.session(&session_id)?.params.clone();
    let mut session = FtpSession::connect((*params).clone()).await?;
    let result = search::size_remote(&mut session, &path).await;
    session.disconnect().await;
    result
}

/// Downloads a server file, opens it, and uploads it again each time it is saved.
#[tauri::command]
pub async fn remote_edit(
    state: State<'_, AppState>,
    session_id: String,
    path: String,
) -> Result<(), AppError> {
    let params = state.session(&session_id)?.params.clone();
    let local = edit::fetch(&params, &path).await?;
    let size = tokio::fs::metadata(&local)
        .await
        .map(|metadata| metadata.len())
        .unwrap_or(0);
    edit::open(&local)?;
    let job = edit::upload_job(session_id, params, local, path, size);
    tokio::spawn(edit::upload_when_saved(
        state.engine.clone(),
        job,
        edit::POLL_INTERVAL,
        edit::WATCH_FOR,
    ));
    Ok(())
}
