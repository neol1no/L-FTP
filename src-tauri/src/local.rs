use std::fs;
use std::path::Path;
use std::time::UNIX_EPOCH;

use serde::Serialize;

use crate::entry::{FileEntry, Listing};
use crate::error::AppError;
use crate::places::{drive_roots, is_drive_root, THIS_PC};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalDirectory {
    pub path: String,
    pub parent: Option<String>,
    pub listing: Listing,
}

fn local_error(path: &Path, error: &std::io::Error) -> AppError {
    AppError::Local {
        path: path.display().to_string(),
        reason: error.to_string(),
    }
}

fn read_entry(path: &Path) -> Option<FileEntry> {
    // Following links is deliberate: the pane shows what opening the item
    // would reach. A broken link has no metadata and is skipped.
    let metadata = fs::metadata(path).ok()?;
    let modified_ms = metadata
        .modified()
        .ok()
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .and_then(|elapsed| i64::try_from(elapsed.as_millis()).ok());
    Some(FileEntry {
        name: path.file_name()?.to_string_lossy().into_owned(),
        is_directory: metadata.is_dir(),
        size: metadata.is_file().then_some(metadata.len()),
        modified_ms,
    })
}

pub fn list_directory(path: &Path) -> Result<LocalDirectory, AppError> {
    let reader = fs::read_dir(path).map_err(|error| local_error(path, &error))?;
    let mut listing = Listing::default();
    for item in reader {
        match item.ok().and_then(|item| read_entry(&item.path())) {
            Some(entry) => listing.entries.push(entry),
            None => listing.skipped += 1,
        }
    }
    Ok(LocalDirectory {
        path: path.display().to_string(),
        parent: if is_drive_root(path) {
            // Above a drive there is the list of drives.
            Some(THIS_PC.to_string())
        } else {
            path.parent()
                .filter(|parent| !parent.as_os_str().is_empty())
                .map(|parent| parent.display().to_string())
        },
        listing,
    })
}

/// The drives, shown as folders, for the "This PC" view.
pub fn list_drives() -> LocalDirectory {
    let entries = drive_roots()
        .into_iter()
        .map(|root| FileEntry {
            name: root
                .display()
                .to_string()
                .trim_end_matches(['\\', '/'])
                .to_string(),
            is_directory: true,
            size: None,
            modified_ms: None,
        })
        .collect();
    LocalDirectory {
        path: THIS_PC.to_string(),
        parent: None,
        listing: Listing {
            entries,
            skipped: 0,
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lists_files_and_folders_with_sizes() {
        let directory = tempfile::tempdir().expect("tempdir");
        fs::write(directory.path().join("a.txt"), b"12345").expect("write");
        fs::create_dir(directory.path().join("sub")).expect("mkdir");

        let result = list_directory(directory.path()).expect("list");

        let mut entries = result.listing.entries;
        entries.sort_by(|a, b| a.name.cmp(&b.name));
        assert_eq!(entries.len(), 2);
        assert_eq!(entries[0].name, "a.txt");
        assert_eq!(entries[0].size, Some(5));
        assert!(!entries[0].is_directory);
        assert!(entries[0].modified_ms.is_some());
        assert_eq!(entries[1].name, "sub");
        assert!(entries[1].is_directory);
        assert_eq!(entries[1].size, None);
    }

    #[test]
    fn reports_the_parent_folder() {
        let directory = tempfile::tempdir().expect("tempdir");
        let child = directory.path().join("child");
        fs::create_dir(&child).expect("mkdir");

        let result = list_directory(&child).expect("list");

        assert_eq!(result.parent, Some(directory.path().display().to_string()));
    }

    #[test]
    fn a_missing_folder_is_an_error_naming_the_path() {
        let directory = tempfile::tempdir().expect("tempdir");
        let missing = directory.path().join("missing");

        let error = list_directory(&missing).expect_err("should fail");

        assert!(error.to_string().contains("missing"));
    }

    #[test]
    fn a_file_is_not_a_folder() {
        let directory = tempfile::tempdir().expect("tempdir");
        let file = directory.path().join("a.txt");
        fs::write(&file, b"x").expect("write");

        assert!(list_directory(&file).is_err());
    }

    #[cfg(windows)]
    #[test]
    fn this_pc_lists_the_drives_as_folders() {
        let drives = list_drives();
        assert_eq!(drives.path, "This PC");
        assert!(drives.parent.is_none());
        assert!(!drives.listing.entries.is_empty());
        assert!(drives
            .listing
            .entries
            .iter()
            .all(|entry| entry.is_directory));
        assert!(drives.listing.entries[0].name.ends_with(':'));
    }

    #[cfg(windows)]
    #[test]
    fn the_parent_of_a_drive_root_is_this_pc() {
        let root = drive_roots().into_iter().next().expect("a drive");
        let listing = list_directory(&root).expect("list");
        assert_eq!(listing.parent.as_deref(), Some("This PC"));
    }
}
