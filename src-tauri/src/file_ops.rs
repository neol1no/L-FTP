//! Creating, renaming and deleting files, locally and on a server.

use std::path::{Path, PathBuf};

use serde::Serialize;

use crate::error::AppError;
use crate::ftp::session::FtpSession;
use crate::ftp::validate::validate_entry_name;
use crate::transfers::plan::{join_remote, EntrySpec};

const MAX_DELETE_DEPTH: usize = 64;

fn invalid(message: impl Into<String>) -> AppError {
    AppError::InvalidInput(message.into())
}

/// A name typed by the user for a new or renamed item.
pub fn checked_name(name: &str) -> Result<&str, AppError> {
    let trimmed = name.trim();
    validate_entry_name(trimmed).map_err(|_| {
        invalid("That name is not allowed. Avoid slashes, control characters and characters Windows forbids.")
    })
}

fn local_error(path: &Path, error: &std::io::Error) -> AppError {
    AppError::Local {
        path: path.display().to_string(),
        reason: error.to_string(),
    }
}

pub fn create_local_folder(parent: &Path, name: &str) -> Result<PathBuf, AppError> {
    let target = parent.join(checked_name(name)?);
    if target.exists() {
        return Err(invalid("Something with that name already exists."));
    }
    std::fs::create_dir(&target).map_err(|error| local_error(&target, &error))?;
    Ok(target)
}

pub fn rename_local(path: &Path, new_name: &str) -> Result<PathBuf, AppError> {
    let target = path.with_file_name(checked_name(new_name)?);
    // On Windows a rename onto an existing file replaces it silently.
    if std::fs::symlink_metadata(&target).is_ok() {
        return Err(invalid("Something with that name already exists."));
    }
    std::fs::rename(path, &target).map_err(|error| local_error(path, &error))?;
    Ok(target)
}

/// Deletes files and folders for good. A link is removed itself, never followed.
pub fn delete_local(path: &Path) -> Result<(), AppError> {
    if path.parent().is_none() {
        return Err(invalid("A drive or root folder cannot be deleted."));
    }
    let metadata = std::fs::symlink_metadata(path).map_err(|error| local_error(path, &error))?;
    let result = if metadata.is_dir() && !metadata.file_type().is_symlink() {
        std::fs::remove_dir_all(path)
    } else if metadata.is_dir() {
        std::fs::remove_dir(path)
    } else {
        std::fs::remove_file(path)
    };
    result.map_err(|error| local_error(path, &error))
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LocalItem {
    pub parent: String,
    pub name: String,
    pub is_directory: bool,
    pub size: Option<u64>,
}

/// Describes files dropped from Explorer so they can be sent like a selection.
pub fn describe_local_paths(paths: &[String]) -> Result<Vec<LocalItem>, AppError> {
    paths
        .iter()
        .map(|raw| {
            let path = Path::new(raw);
            let metadata =
                std::fs::symlink_metadata(path).map_err(|error| local_error(path, &error))?;
            let name = path
                .file_name()
                .ok_or_else(|| invalid("That item has no name."))?
                .to_string_lossy()
                .into_owned();
            let parent = path
                .parent()
                .ok_or_else(|| invalid("That item has no folder."))?
                .display()
                .to_string();
            Ok(LocalItem {
                parent,
                name,
                is_directory: metadata.is_dir(),
                size: metadata.is_file().then_some(metadata.len()),
            })
        })
        .collect()
}

pub async fn create_remote_folder(
    session: &mut FtpSession,
    parent: &str,
    name: &str,
) -> Result<String, AppError> {
    let path = join_remote(parent, checked_name(name)?);
    session.make_directory(&path).await?;
    Ok(path)
}

pub async fn rename_remote(
    session: &mut FtpSession,
    path: &str,
    new_name: &str,
) -> Result<String, AppError> {
    let folder = path.rsplit_once('/').map_or("", |(folder, _)| folder);
    let target = format!("{folder}/{}", checked_name(new_name)?);
    if session.file_size(&target).await?.is_some() {
        return Err(invalid("A file with that name already exists."));
    }
    session.rename(path, &target).await?;
    Ok(target)
}

/// Deletes a file, or a folder with everything inside it.
pub async fn delete_remote(
    session: &mut FtpSession,
    folder: &str,
    entries: &[EntrySpec],
) -> Result<(), AppError> {
    for entry in entries {
        let path = join_remote(folder, checked_remote_name(&entry.name)?);
        delete_remote_item(session, &path, entry.is_directory, 0).await?;
    }
    Ok(())
}

fn checked_remote_name(name: &str) -> Result<&str, AppError> {
    validate_entry_name(name).map_err(|_| invalid("That name is not allowed."))
}

fn delete_remote_item<'a>(
    session: &'a mut FtpSession,
    path: &'a str,
    is_directory: bool,
    depth: usize,
) -> std::pin::Pin<Box<dyn std::future::Future<Output = Result<(), AppError>> + Send + 'a>> {
    Box::pin(async move {
        if !is_directory {
            return session.remove_file(path).await;
        }
        if depth > MAX_DELETE_DEPTH {
            return Err(invalid("That folder is nested too deeply to delete."));
        }
        let children = session.list_directory(Some(path)).await?.listing.entries;
        for child in children {
            let child_path = join_remote(path, &child.name);
            delete_remote_item(session, &child_path, child.is_directory, depth + 1).await?;
        }
        session.remove_directory(path).await
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_and_trims_ordinary_names() {
        assert_eq!(checked_name("  new folder ").expect("ok"), "new folder");
    }

    #[test]
    fn rejects_names_that_could_escape_or_break() {
        for bad in ["", "  ", "..", "a/b", "a\\b", "CON", "x\ny", "q?"] {
            assert!(checked_name(bad).is_err(), "{bad:?}");
        }
    }

    #[test]
    fn creates_a_local_folder_and_refuses_duplicates() {
        let base = tempfile::tempdir().expect("tempdir");
        let created = create_local_folder(base.path(), "site").expect("create");
        assert!(created.is_dir());
        assert!(create_local_folder(base.path(), "site").is_err());
        assert!(create_local_folder(base.path(), "../escape").is_err());
    }

    #[test]
    fn renames_in_place_and_never_replaces_an_existing_file() {
        let base = tempfile::tempdir().expect("tempdir");
        std::fs::write(base.path().join("a.txt"), b"a").expect("write");
        std::fs::write(base.path().join("b.txt"), b"b").expect("write");

        assert!(rename_local(&base.path().join("a.txt"), "b.txt").is_err());
        assert_eq!(
            std::fs::read(base.path().join("b.txt")).expect("read"),
            b"b"
        );

        let renamed = rename_local(&base.path().join("a.txt"), "c.txt").expect("rename");
        assert_eq!(renamed, base.path().join("c.txt"));
        assert!(!base.path().join("a.txt").exists());
        assert!(rename_local(&renamed, "../out.txt").is_err());
    }

    #[test]
    fn deletes_files_and_whole_folders() {
        let base = tempfile::tempdir().expect("tempdir");
        let folder = base.path().join("tree");
        std::fs::create_dir_all(folder.join("deep")).expect("mkdir");
        std::fs::write(folder.join("deep").join("x.txt"), b"x").expect("write");
        let file = base.path().join("f.txt");
        std::fs::write(&file, b"f").expect("write");

        delete_local(&folder).expect("folder");
        delete_local(&file).expect("file");

        assert!(!folder.exists());
        assert!(!file.exists());
    }

    #[test]
    fn deleting_a_missing_path_is_an_error() {
        let base = tempfile::tempdir().expect("tempdir");
        assert!(delete_local(&base.path().join("nope")).is_err());
    }

    #[test]
    fn describes_dropped_paths() {
        let base = tempfile::tempdir().expect("tempdir");
        std::fs::write(base.path().join("a.txt"), b"abc").expect("write");
        std::fs::create_dir(base.path().join("dir")).expect("mkdir");

        let items = describe_local_paths(&[
            base.path().join("a.txt").display().to_string(),
            base.path().join("dir").display().to_string(),
        ])
        .expect("describe");

        assert_eq!(items[0].name, "a.txt");
        assert_eq!(items[0].size, Some(3));
        assert!(!items[0].is_directory);
        assert!(items[1].is_directory);
        assert_eq!(items[1].size, None);
        assert_eq!(items[0].parent, base.path().display().to_string());
    }
}
