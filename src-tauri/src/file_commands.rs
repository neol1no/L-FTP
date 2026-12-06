use std::path::{Path, PathBuf};

use tauri::State;

use crate::error::AppError;
use crate::file_ops::{self, LocalItem};
use crate::ftp::session::FtpSession;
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
