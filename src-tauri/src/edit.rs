//! Editing a file that lives on a server: it is downloaded to a temporary
//! folder, opened in the program the system picks for it, and uploaded again
//! each time it is saved.

use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, SystemTime};

use tokio::sync::watch;

use crate::error::AppError;
use crate::ftp::file_io::Signal;
use crate::ftp::session::{ConnectParams, FtpSession};
use crate::ftp::validate::validate_entry_name;
use crate::transfers::engine::TransferEngine;
use crate::transfers::model::{Direction, Job};

pub const POLL_INTERVAL: Duration = Duration::from_secs(1);
pub const WATCH_FOR: Duration = Duration::from_secs(12 * 60 * 60);

/// Files that run as programs when opened. A server could put one anywhere,
/// so these are never opened from here.
const PROGRAM_EXTENSIONS: [&str; 22] = [
    "exe", "com", "bat", "cmd", "scr", "msi", "msp", "ps1", "psm1", "vbs", "vbe", "js", "jse",
    "wsf", "wsh", "hta", "lnk", "reg", "jar", "cpl", "dll", "scf",
];

/// The folder edits are kept in, below the system's temporary folder.
pub fn edit_folder() -> PathBuf {
    std::env::temp_dir().join("l-ftp-edit")
}

/// Removes what earlier runs left behind.
pub fn clear_edit_folder() {
    let _ = std::fs::remove_dir_all(edit_folder());
}

pub fn check_openable(name: &str) -> Result<(), AppError> {
    validate_entry_name(name)
        .map_err(|_| AppError::InvalidInput("That file name is not allowed.".into()))?;
    let extension = Path::new(name)
        .extension()
        .and_then(|extension| extension.to_str())
        .map(str::to_ascii_lowercase);
    if extension.is_some_and(|extension| PROGRAM_EXTENSIONS.contains(&extension.as_str())) {
        return Err(AppError::InvalidInput(
            "This kind of file runs as a program, so it is not opened from here. Download it instead."
                .into(),
        ));
    }
    Ok(())
}

pub fn modified(path: &Path) -> Option<SystemTime> {
    std::fs::metadata(path)
        .and_then(|metadata| metadata.modified())
        .ok()
}

/// Uploads the file again whenever it changes and then stays unchanged for one
/// poll, so a program that saves in several steps is uploaded once.
pub async fn upload_when_saved(
    engine: TransferEngine,
    job: Job,
    poll: Duration,
    keep_watching: Duration,
) {
    let mut seen = modified(&job.local_path);
    let mut changed = false;
    let ends_at = tokio::time::Instant::now() + keep_watching;
    while tokio::time::Instant::now() < ends_at {
        tokio::time::sleep(poll).await;
        let now = modified(&job.local_path);
        if now != seen {
            seen = now;
            changed = true;
        } else if changed {
            changed = false;
            engine.enqueue(vec![job.clone()]);
        }
    }
}

/// Downloads `remote` for editing and returns where it was put.
pub async fn fetch(params: &ConnectParams, remote: &str) -> Result<PathBuf, AppError> {
    let name = remote.rsplit('/').next().unwrap_or(remote);
    check_openable(name)?;
    let folder = edit_folder().join(uuid::Uuid::new_v4().to_string());
    tokio::fs::create_dir_all(&folder)
        .await
        .map_err(|error| AppError::Local {
            path: folder.display().to_string(),
            reason: error.to_string(),
        })?;
    let target = folder.join(name);
    let part = folder.join(format!("{name}.part"));
    let mut session = FtpSession::connect(params.clone()).await?;
    let (_keep, mut signal) = watch::channel(Signal::Run);
    let outcome = session
        .download(remote, &part, 0, &mut signal, &mut |_| {})
        .await;
    session.disconnect().await;
    outcome?;
    tokio::fs::rename(&part, &target)
        .await
        .map_err(|error| AppError::Local {
            path: target.display().to_string(),
            reason: error.to_string(),
        })?;
    Ok(target)
}

/// Opens a file in the program the system associates with it.
pub fn open(path: &Path) -> Result<(), AppError> {
    #[cfg(windows)]
    let mut command = std::process::Command::new("explorer.exe");
    #[cfg(target_os = "macos")]
    let mut command = std::process::Command::new("open");
    #[cfg(all(not(windows), not(target_os = "macos")))]
    let mut command = std::process::Command::new("xdg-open");
    command
        .arg(path)
        .spawn()
        .map(|_| ())
        .map_err(|error| AppError::Local {
            path: path.display().to_string(),
            reason: error.to_string(),
        })
}

pub fn upload_job(
    session_id: String,
    params: Arc<ConnectParams>,
    local: PathBuf,
    remote: String,
    size: u64,
) -> Job {
    let name = remote.rsplit('/').next().unwrap_or(&remote).to_string();
    let destination = remote
        .rsplit_once('/')
        .map_or(
            "/",
            |(folder, _)| if folder.is_empty() { "/" } else { folder },
        )
        .to_string();
    Job {
        session_id,
        params,
        direction: Direction::Upload,
        local_path: local,
        remote_path: remote,
        name,
        destination,
        bytes_total: size,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn programs_are_never_opened() {
        assert!(check_openable("setup.EXE").is_err());
        assert!(check_openable("run.ps1").is_err());
        assert!(check_openable("shortcut.lnk").is_err());
        assert!(check_openable("notes.txt").is_ok());
        assert!(check_openable("archive.tar.gz").is_ok());
    }

    #[test]
    fn unsafe_names_are_refused() {
        assert!(check_openable("..").is_err());
        assert!(check_openable("").is_err());
    }
}
