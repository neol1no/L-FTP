//! Looking for a newer release on GitHub and installing it.
//!
//! The release feed and the signature check come from the Tauri updater
//! plugin. An update is only installed if its signature matches the public
//! key in `tauri.conf.json`, so a changed download is refused.

use serde::Serialize;
use tauri::{AppHandle, Emitter};
use tauri_plugin_updater::UpdaterExt;

use crate::error::AppError;
use crate::ftp::validate::sanitize_display;

const MAX_NOTES_LENGTH: usize = 800;

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateStatus {
    pub available: bool,
    pub current_version: String,
    pub version: Option<String>,
    pub notes: Option<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct UpdateProgress {
    downloaded: u64,
    total: Option<u64>,
}

/// Release notes come from the internet, so they are cleaned and shortened.
fn clean_notes(notes: Option<String>) -> Option<String> {
    let text: String = sanitize_display(notes?.as_str())
        .chars()
        .take(MAX_NOTES_LENGTH)
        .collect();
    let trimmed = text.trim();
    (!trimmed.is_empty()).then(|| trimmed.to_string())
}

fn status(current_version: String, newer: Option<(String, Option<String>)>) -> UpdateStatus {
    match newer {
        Some((version, notes)) => UpdateStatus {
            available: true,
            current_version,
            version: Some(version),
            notes: clean_notes(notes),
        },
        None => UpdateStatus {
            available: false,
            current_version,
            version: None,
            notes: None,
        },
    }
}

fn failed(error: impl std::fmt::Display) -> AppError {
    AppError::Update(sanitize_display(&error.to_string()))
}

#[tauri::command]
pub async fn check_for_update(app: AppHandle) -> Result<UpdateStatus, AppError> {
    let update = app
        .updater()
        .map_err(failed)?
        .check()
        .await
        .map_err(failed)?;
    let current = app.package_info().version.to_string();
    Ok(status(
        current,
        update.map(|update| (update.version, update.body)),
    ))
}

/// Downloads the newer release and runs its installer. Progress is reported
/// on `update-progress`. The installer closes the app when it takes over.
#[tauri::command]
pub async fn install_update(app: AppHandle) -> Result<(), AppError> {
    let Some(update) = app
        .updater()
        .map_err(failed)?
        .check()
        .await
        .map_err(failed)?
    else {
        return Err(AppError::Update("There is no newer release.".into()));
    };
    let mut downloaded = 0_u64;
    let progress_app = app.clone();
    update
        .download_and_install(
            move |chunk, total| {
                downloaded += chunk as u64;
                let _ = progress_app.emit("update-progress", UpdateProgress { downloaded, total });
            },
            || {},
        )
        .await
        .map_err(failed)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn no_newer_release_reports_nothing_available() {
        let result = status("0.1.0".into(), None);
        assert!(!result.available);
        assert_eq!(result.version, None);
        assert_eq!(result.current_version, "0.1.0");
    }

    #[test]
    fn a_newer_release_carries_its_version_and_notes() {
        let result = status(
            "0.1.0".into(),
            Some(("0.2.0".into(), Some("Fixes downloads.".into()))),
        );
        assert!(result.available);
        assert_eq!(result.version.as_deref(), Some("0.2.0"));
        assert_eq!(result.notes.as_deref(), Some("Fixes downloads."));
    }

    #[test]
    fn release_notes_are_stripped_of_control_sequences_and_limited() {
        let hostile = format!("\u{1b}[2Jclean{}", "x".repeat(2000));
        let notes = clean_notes(Some(hostile)).expect("notes");
        assert!(notes.starts_with("clean"));
        assert!(!notes.contains('\u{1b}'));
        assert!(notes.chars().count() <= MAX_NOTES_LENGTH);
    }

    #[test]
    fn empty_notes_are_left_out() {
        assert_eq!(clean_notes(None), None);
        assert_eq!(clean_notes(Some("  \n ".into())), None);
    }

    #[test]
    fn serializes_for_the_window_in_camel_case() {
        let json = serde_json::to_value(status("0.1.0".into(), None)).expect("json");
        assert_eq!(json["currentVersion"], "0.1.0");
        assert_eq!(json["available"], false);
    }
}
