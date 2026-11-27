//! Where downloaded files may be written.
//!
//! Names come from a server, so every path is built from validated names
//! under a base folder the user chose, and never through a link.

use std::fs::Metadata;
use std::path::{Path, PathBuf};

use crate::error::AppError;
use crate::ftp::validate::validate_entry_name;

#[cfg(windows)]
fn is_link(metadata: &Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;
    // Junctions are reparse points but not symlinks, and they redirect just the same.
    metadata.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0 || metadata.is_symlink()
}

#[cfg(not(windows))]
fn is_link(metadata: &Metadata) -> bool {
    metadata.is_symlink()
}

fn unsafe_path(reason: &str) -> AppError {
    AppError::InvalidInput(format!(
        "Refused to write outside the chosen folder: {reason}."
    ))
}

/// Joins validated names onto `base`. Fails if any name is unsafe or if an
/// existing part of the path is a link, which could lead outside `base`.
pub fn safe_join(base: &Path, names: &[&str]) -> Result<PathBuf, AppError> {
    let mut path = base.to_path_buf();
    for name in names {
        validate_entry_name(name).map_err(|_| {
            unsafe_path(&format!("\"{}\" is not a safe name", name.escape_default()))
        })?;
        path.push(name);
        if let Ok(metadata) = std::fs::symlink_metadata(&path) {
            if is_link(&metadata) {
                return Err(unsafe_path("it would go through a link"));
            }
        }
    }
    Ok(path)
}

/// "photo.png" becomes "photo (2).png". Used when the user keeps both files.
pub fn numbered_name(name: &str, number: u32) -> String {
    match name.rfind('.') {
        Some(dot) if dot > 0 => format!("{} ({number}){}", &name[..dot], &name[dot..]),
        _ => format!("{name} ({number})"),
    }
}

pub fn part_path(target: &Path) -> PathBuf {
    let mut name = target.file_name().unwrap_or_default().to_os_string();
    name.push(".part");
    target.with_file_name(name)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn joins_safe_names_under_the_base() {
        let base = tempfile::tempdir().expect("tempdir");
        let path = safe_join(base.path(), &["site", "index.html"]).expect("join");
        assert_eq!(path, base.path().join("site").join("index.html"));
    }

    #[test]
    fn rejects_traversal_separators_and_device_names() {
        let base = tempfile::tempdir().expect("tempdir");
        for bad in [
            "..", "a/b", "a\\b", "CON", "nul.txt", "x\0y", "bad:name", "",
        ] {
            assert!(safe_join(base.path(), &[bad]).is_err(), "{bad:?}");
        }
        assert!(safe_join(base.path(), &["ok", ".."]).is_err());
    }

    #[test]
    fn refuses_to_pass_through_a_symlinked_folder() {
        let base = tempfile::tempdir().expect("tempdir");
        let outside = tempfile::tempdir().expect("tempdir");
        let link = base.path().join("link");
        #[cfg(windows)]
        let created = std::os::windows::fs::symlink_dir(outside.path(), &link);
        #[cfg(not(windows))]
        let created = std::os::unix::fs::symlink(outside.path(), &link);
        if created.is_err() {
            // Creating symlinks needs a privilege on Windows. Junctions are
            // covered by the same check, so try one of those instead.
            let status = std::process::Command::new("cmd")
                .args(["/C", "mklink", "/J"])
                .arg(&link)
                .arg(outside.path())
                .output();
            if status.map(|out| !out.status.success()).unwrap_or(true) {
                eprintln!("skipped: cannot create a link on this machine");
                return;
            }
        }
        assert!(safe_join(base.path(), &["link", "file.txt"]).is_err());
    }

    #[test]
    fn numbers_names_before_the_extension() {
        assert_eq!(numbered_name("photo.png", 2), "photo (2).png");
        assert_eq!(numbered_name("archive.tar.gz", 1), "archive.tar (1).gz");
        assert_eq!(numbered_name("README", 3), "README (3)");
        assert_eq!(numbered_name(".htaccess", 1), ".htaccess (1)");
    }

    #[test]
    fn part_files_sit_next_to_the_target() {
        let target = Path::new("C:/downloads/movie.mp4");
        assert_eq!(part_path(target), Path::new("C:/downloads/movie.mp4.part"));
    }
}
