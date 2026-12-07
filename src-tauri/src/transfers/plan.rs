//! Turns "send these folders and files" into a list of single-file transfers,
//! and finds which of them would replace something that already exists.

use std::path::{Path, PathBuf};
use std::sync::Arc;

use serde::{Deserialize, Serialize};

use super::model::{Direction, Job};
use super::paths::{numbered_name, safe_join};
use crate::error::AppError;
use crate::ftp::session::{ConnectParams, FtpSession};
use crate::ftp::validate::validate_command_argument;

const MAX_FILES_PER_PLAN: usize = 50_000;
const MAX_FOLDER_DEPTH: usize = 64;

/// One selected row in the source pane.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EntrySpec {
    pub name: String,
    pub is_directory: bool,
    pub size: Option<u64>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Resolution {
    Overwrite,
    Skip,
    Rename,
}

#[derive(Debug, Clone)]
pub struct PlanItem {
    /// Path below the chosen folder, shown to the user and used to rebuild paths.
    pub relative: Vec<String>,
    pub local_path: PathBuf,
    pub remote_path: String,
    pub size: u64,
    /// Set when something already exists at the destination.
    pub existing_size: Option<u64>,
}

impl PlanItem {
    pub fn display_name(&self) -> String {
        self.relative.join("/")
    }
}

pub struct Plan {
    pub session_id: String,
    pub direction: Direction,
    pub params: Arc<ConnectParams>,
    pub local_dirs: Vec<PathBuf>,
    pub remote_dirs: Vec<String>,
    pub items: Vec<PlanItem>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConflictInfo {
    pub path: String,
    pub existing_size: Option<u64>,
    pub incoming_size: u64,
}

impl Plan {
    pub fn conflicts(&self) -> Vec<ConflictInfo> {
        self.items
            .iter()
            .filter(|item| item.existing_size.is_some())
            .map(|item| ConflictInfo {
                path: item.display_name(),
                existing_size: item.existing_size,
                incoming_size: item.size,
            })
            .collect()
    }

    pub fn total_bytes(&self) -> u64 {
        self.items.iter().map(|item| item.size).sum()
    }
}

pub fn join_remote(folder: &str, name: &str) -> String {
    if folder.ends_with('/') {
        format!("{folder}{name}")
    } else {
        format!("{folder}/{name}")
    }
}

fn last_segment(path: &str) -> String {
    path.trim_end_matches('/')
        .rsplit('/')
        .next()
        .filter(|segment| !segment.is_empty())
        .unwrap_or("/")
        .to_string()
}

fn too_many() -> AppError {
    AppError::InvalidInput(format!(
        "That selection has more than {MAX_FILES_PER_PLAN} files. Transfer it in smaller parts."
    ))
}

fn local_error(path: &Path, error: &std::io::Error) -> AppError {
    AppError::Local {
        path: path.display().to_string(),
        reason: error.to_string(),
    }
}

fn check_local_name(name: &str) -> Result<(), AppError> {
    let invalid = name.is_empty()
        || name == "."
        || name == ".."
        || name.contains(['/', '\\'])
        || validate_command_argument(name).is_err();
    if invalid {
        return Err(AppError::InvalidInput(format!(
            "\"{}\" cannot be sent because its name is not allowed.",
            name.escape_default()
        )));
    }
    Ok(())
}

/// Lists what an upload of `entries` from `local_folder` to `remote_folder`
/// would send. Links are skipped so a folder cannot pull in files from elsewhere.
pub async fn plan_upload(
    session: &mut FtpSession,
    local_folder: &Path,
    remote_folder: &str,
    entries: &[EntrySpec],
) -> Result<(Vec<PlanItem>, Vec<String>), AppError> {
    let mut items = Vec::new();
    let mut remote_dirs = Vec::new();
    let mut pending: Vec<(PathBuf, String, Vec<String>)> = Vec::new();
    let mut top_level = Vec::new();
    for entry in entries {
        check_local_name(&entry.name)?;
        top_level.push((
            local_folder.join(&entry.name),
            join_remote(remote_folder, &entry.name),
            vec![entry.name.clone()],
        ));
    }
    pending.extend(top_level.into_iter().rev());

    while let Some((local, remote, relative)) = pending.pop() {
        let metadata = std::fs::symlink_metadata(&local).map_err(|e| local_error(&local, &e))?;
        if metadata.file_type().is_symlink() {
            continue;
        }
        if metadata.is_dir() {
            if relative.len() > MAX_FOLDER_DEPTH {
                return Err(AppError::InvalidInput(
                    "That folder is nested too deeply.".into(),
                ));
            }
            remote_dirs.push(remote.clone());
            let mut children: Vec<_> = std::fs::read_dir(&local)
                .map_err(|e| local_error(&local, &e))?
                .filter_map(Result::ok)
                .map(|child| child.file_name().to_string_lossy().into_owned())
                .collect();
            children.sort();
            for name in children.into_iter().rev() {
                check_local_name(&name)?;
                let mut child_relative = relative.clone();
                child_relative.push(name.clone());
                pending.push((
                    local.join(&name),
                    join_remote(&remote, &name),
                    child_relative,
                ));
            }
        } else if metadata.is_file() {
            if items.len() >= MAX_FILES_PER_PLAN {
                return Err(too_many());
            }
            let existing_size = session.file_size(&remote).await?;
            items.push(PlanItem {
                relative,
                local_path: local,
                remote_path: remote,
                size: metadata.len(),
                existing_size,
            });
        }
    }
    Ok((items, remote_dirs))
}

/// Lists what a download of `entries` from `remote_folder` into
/// `local_folder` would fetch. Every local path is built from validated names.
pub async fn plan_download(
    session: &mut FtpSession,
    remote_folder: &str,
    local_folder: &Path,
    entries: &[EntrySpec],
) -> Result<(Vec<PlanItem>, Vec<PathBuf>), AppError> {
    let mut items = Vec::new();
    let mut local_dirs = Vec::new();
    let mut pending: Vec<(String, Vec<String>, bool, Option<u64>)> = entries
        .iter()
        .rev()
        .map(|entry| {
            (
                join_remote(remote_folder, &entry.name),
                vec![entry.name.clone()],
                entry.is_directory,
                entry.size,
            )
        })
        .collect();

    while let Some((remote, relative, is_directory, size)) = pending.pop() {
        let names: Vec<&str> = relative.iter().map(String::as_str).collect();
        let local = safe_join(local_folder, &names)?;
        if is_directory {
            if relative.len() > MAX_FOLDER_DEPTH {
                return Err(AppError::InvalidInput(
                    "That folder is nested too deeply.".into(),
                ));
            }
            local_dirs.push(local);
            let directory = session.list_directory(Some(&remote)).await?;
            let mut children = directory.listing.entries;
            children.sort_by(|a, b| a.name.cmp(&b.name));
            for child in children.into_iter().rev() {
                let mut child_relative = relative.clone();
                child_relative.push(child.name.clone());
                pending.push((
                    join_remote(&remote, &child.name),
                    child_relative,
                    child.is_directory,
                    child.size,
                ));
            }
        } else {
            if items.len() >= MAX_FILES_PER_PLAN {
                return Err(too_many());
            }
            let size = match size {
                Some(size) => size,
                None => session.file_size(&remote).await?.unwrap_or(0),
            };
            let existing_size = match std::fs::symlink_metadata(&local) {
                Ok(metadata) if metadata.is_dir() => {
                    return Err(AppError::InvalidInput(format!(
                        "A folder named \"{}\" already exists where this file would go.",
                        relative.join("/")
                    )));
                }
                Ok(metadata) => Some(metadata.len()),
                Err(_) => None,
            };
            items.push(PlanItem {
                relative,
                local_path: local,
                remote_path: remote,
                size,
                existing_size,
            });
        }
    }
    Ok((items, local_dirs))
}

/// Applies the user's choices. `resolutions` lines up with `Plan::conflicts`;
/// a conflict without an answer is skipped, never overwritten.
pub fn apply_resolutions(items: &[PlanItem], resolutions: &[Resolution]) -> Vec<(PlanItem, bool)> {
    let mut answers = resolutions.iter();
    let mut kept = Vec::new();
    for item in items {
        if item.existing_size.is_none() {
            kept.push((item.clone(), false));
            continue;
        }
        match answers.next().copied().unwrap_or(Resolution::Skip) {
            Resolution::Skip => {}
            Resolution::Overwrite => kept.push((item.clone(), false)),
            Resolution::Rename => kept.push((item.clone(), true)),
        }
    }
    kept
}

fn sibling(path: &Path, name: &str) -> PathBuf {
    path.with_file_name(name)
}

fn replace_last(relative: &[String], name: &str) -> Vec<String> {
    let mut renamed = relative.to_vec();
    if let Some(last) = renamed.last_mut() {
        *last = name.to_string();
    }
    renamed
}

async fn free_local_name(item: &PlanItem) -> Result<(PathBuf, String), AppError> {
    let original = item.relative.last().cloned().unwrap_or_default();
    for number in 1..10_000 {
        let name = numbered_name(&original, number);
        let candidate = sibling(&item.local_path, &name);
        if tokio::fs::symlink_metadata(&candidate).await.is_err() {
            return Ok((candidate, name));
        }
    }
    Err(AppError::InvalidInput("Could not find a free name.".into()))
}

async fn free_remote_name(
    session: &mut FtpSession,
    item: &PlanItem,
) -> Result<(String, String), AppError> {
    let original = item.relative.last().cloned().unwrap_or_default();
    let folder = item
        .remote_path
        .rsplit_once('/')
        .map_or("", |(folder, _)| folder);
    for number in 1..10_000 {
        let name = numbered_name(&original, number);
        let candidate = format!("{folder}/{name}");
        if session.file_size(&candidate).await?.is_none() {
            return Ok((candidate, name));
        }
    }
    Err(AppError::InvalidInput("Could not find a free name.".into()))
}

/// Creates folders, resolves renames and returns the jobs to queue.
pub async fn prepare_jobs(plan: &Plan, resolutions: &[Resolution]) -> Result<Vec<Job>, AppError> {
    let chosen = apply_resolutions(&plan.items, resolutions);
    let mut session = match plan.direction {
        Direction::Upload => Some(FtpSession::connect((*plan.params).clone()).await?),
        Direction::Download => None,
    };

    for folder in &plan.local_dirs {
        tokio::fs::create_dir_all(folder)
            .await
            .map_err(|error| local_error(folder, &error))?;
    }
    if let Some(session) = session.as_mut() {
        for folder in &plan.remote_dirs {
            // The folder may already exist, which is fine. A real problem
            // shows up when the first file is sent into it.
            let _ = session.make_directory(folder).await;
        }
    }

    let mut jobs = Vec::new();
    for (mut item, rename) in chosen {
        if rename {
            match session.as_mut() {
                Some(session) => {
                    let (remote, name) = free_remote_name(session, &item).await?;
                    item.relative = replace_last(&item.relative, &name);
                    item.remote_path = remote;
                }
                None => {
                    let (local, name) = free_local_name(&item).await?;
                    item.relative = replace_last(&item.relative, &name);
                    item.local_path = local;
                }
            }
        }
        let destination = match plan.direction {
            Direction::Upload => last_segment(
                item.remote_path
                    .rsplit_once('/')
                    .map_or("/", |(folder, _)| folder),
            ),
            Direction::Download => item
                .local_path
                .parent()
                .and_then(Path::file_name)
                .map(|name| name.to_string_lossy().into_owned())
                .unwrap_or_default(),
        };
        jobs.push(Job {
            session_id: plan.session_id.clone(),
            params: Arc::clone(&plan.params),
            direction: plan.direction,
            local_path: item.local_path.clone(),
            remote_path: item.remote_path.clone(),
            name: item.display_name(),
            destination,
            bytes_total: item.size,
        });
    }
    if let Some(mut session) = session {
        session.disconnect().await;
    }
    Ok(jobs)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn item(name: &str, existing: Option<u64>) -> PlanItem {
        PlanItem {
            relative: vec![name.to_string()],
            local_path: PathBuf::from(format!("C:/dl/{name}")),
            remote_path: format!("/{name}"),
            size: 10,
            existing_size: existing,
        }
    }

    #[test]
    fn joins_remote_paths_with_one_separator() {
        assert_eq!(join_remote("/a", "b"), "/a/b");
        assert_eq!(join_remote("/", "b"), "/b");
        assert_eq!(join_remote("/a/", "b"), "/a/b");
    }

    #[test]
    fn names_the_last_folder_for_the_destination_label() {
        assert_eq!(last_segment("/public_html/assets"), "assets");
        assert_eq!(last_segment("/"), "/");
    }

    #[test]
    fn items_without_a_conflict_are_always_kept() {
        let kept = apply_resolutions(&[item("a", None), item("b", None)], &[]);
        assert_eq!(kept.len(), 2);
        assert!(kept.iter().all(|(_, rename)| !rename));
    }

    #[test]
    fn answers_apply_to_conflicts_in_order() {
        let items = [
            item("a", Some(1)),
            item("b", None),
            item("c", Some(2)),
            item("d", Some(3)),
        ];
        let kept = apply_resolutions(
            &items,
            &[Resolution::Skip, Resolution::Rename, Resolution::Overwrite],
        );
        let names: Vec<(String, bool)> = kept
            .iter()
            .map(|(item, rename)| (item.display_name(), *rename))
            .collect();
        assert_eq!(
            names,
            [("b".into(), false), ("c".into(), true), ("d".into(), false)]
        );
    }

    #[test]
    fn a_conflict_without_an_answer_is_skipped_not_overwritten() {
        let kept = apply_resolutions(&[item("a", Some(1))], &[]);
        assert!(kept.is_empty());
    }

    #[test]
    fn rejects_local_names_that_could_escape_or_inject() {
        for bad in ["", "..", "a/b", "a\\b", "x\r\ny"] {
            assert!(check_local_name(bad).is_err(), "{bad:?}");
        }
        assert!(check_local_name("fine name.txt").is_ok());
    }

    #[test]
    fn the_plan_reports_conflicts_with_sizes() {
        let plan = Plan {
            session_id: "s".into(),
            direction: Direction::Download,
            params: Arc::new(ConnectParams {
                server_id: "s".into(),
                key_path: String::new(),
                proxy: None,
                host: "h".into(),
                port: 21,
                user: "u".into(),
                password: "p".into(),
                encryption: crate::servers::model::Encryption::Plain,
                pinned_fingerprint: None,
                start_folder: String::new(),
            }),
            local_dirs: vec![],
            remote_dirs: vec![],
            items: vec![item("a", Some(4)), item("b", None)],
        };
        assert_eq!(
            plan.conflicts(),
            vec![ConflictInfo {
                path: "a".into(),
                existing_size: Some(4),
                incoming_size: 10
            }]
        );
        assert_eq!(plan.total_bytes(), 20);
    }
}
