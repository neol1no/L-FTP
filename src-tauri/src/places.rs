//! The shortcuts shown beside the local file list: the usual folders and the
//! drives, like the navigation pane in Explorer.

use std::path::{Path, PathBuf};

use serde::Serialize;

/// The name of the view that lists the drives. It is not a real folder.
pub const THIS_PC: &str = "This PC";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum PlaceKind {
    ThisPc,
    Home,
    Desktop,
    Documents,
    Downloads,
    Pictures,
    Music,
    Videos,
    Drive,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Place {
    pub name: String,
    pub path: String,
    pub kind: PlaceKind,
    /// Space left on a drive, when the system says.
    pub free_bytes: Option<u64>,
}

/// Roots of the drives that exist right now, such as `C:\`.
#[cfg(windows)]
pub fn drive_roots() -> Vec<PathBuf> {
    ('A'..='Z')
        .map(|letter| PathBuf::from(format!("{letter}:\\")))
        .filter(|root| root.exists())
        .collect()
}

#[cfg(not(windows))]
pub fn drive_roots() -> Vec<PathBuf> {
    vec![PathBuf::from("/")]
}

/// Bytes a drive has free for the current user.
#[cfg(windows)]
fn free_space(root: &Path) -> Option<u64> {
    use std::os::windows::ffi::OsStrExt;

    use windows::core::PCWSTR;
    use windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;

    let wide: Vec<u16> = root.as_os_str().encode_wide().chain([0]).collect();
    let mut free = 0_u64;
    // SAFETY: the path is null-terminated and `free` is valid for the call.
    unsafe { GetDiskFreeSpaceExW(PCWSTR(wide.as_ptr()), Some(&mut free), None, None) }
        .ok()
        .map(|()| free)
}

#[cfg(not(windows))]
fn free_space(_root: &Path) -> Option<u64> {
    None
}

/// `This PC/C:` is how the file list names a drive it just listed. Turn it
/// back into a path the system understands. Other paths are left alone.
pub fn resolve_path(input: &str) -> PathBuf {
    let prefix = THIS_PC;
    let rest = input
        .strip_prefix(prefix)
        .and_then(|rest| rest.strip_prefix(['/', '\\']));
    match rest {
        Some(drive) if is_drive_name(drive) => PathBuf::from(format!("{drive}\\")),
        _ => PathBuf::from(input),
    }
}

fn is_drive_name(text: &str) -> bool {
    let mut chars = text.chars();
    matches!(
        (chars.next(), chars.next(), chars.next()),
        (Some(letter), Some(':'), None) if letter.is_ascii_alphabetic()
    )
}

pub fn is_this_pc(input: &str) -> bool {
    input == THIS_PC
}

/// True for the top of a drive, where there is no folder above to go up to.
pub fn is_drive_root(path: &Path) -> bool {
    cfg!(windows) && path.parent().is_none() && path.has_root()
}

fn place(name: &str, folder: Option<PathBuf>, kind: PlaceKind) -> Option<Place> {
    let folder = folder.filter(|folder| folder.is_dir())?;
    Some(Place {
        name: name.to_string(),
        path: folder.display().to_string(),
        kind,
        free_bytes: None,
    })
}

pub struct KnownFolders {
    pub home: Option<PathBuf>,
    pub desktop: Option<PathBuf>,
    pub documents: Option<PathBuf>,
    pub downloads: Option<PathBuf>,
    pub pictures: Option<PathBuf>,
    pub music: Option<PathBuf>,
    pub videos: Option<PathBuf>,
}

/// This PC first, then the user's folders that exist, then the drives.
pub fn build_places(folders: KnownFolders, drives: Vec<PathBuf>) -> Vec<Place> {
    let mut places = vec![Place {
        name: THIS_PC.to_string(),
        path: THIS_PC.to_string(),
        kind: PlaceKind::ThisPc,
        free_bytes: None,
    }];
    places.extend(
        [
            place("Home", folders.home, PlaceKind::Home),
            place("Desktop", folders.desktop, PlaceKind::Desktop),
            place("Documents", folders.documents, PlaceKind::Documents),
            place("Downloads", folders.downloads, PlaceKind::Downloads),
            place("Pictures", folders.pictures, PlaceKind::Pictures),
            place("Music", folders.music, PlaceKind::Music),
            place("Videos", folders.videos, PlaceKind::Videos),
        ]
        .into_iter()
        .flatten(),
    );
    places.extend(drives.into_iter().map(|root| {
        let text = root.display().to_string();
        let name = text.trim_end_matches(['\\', '/']);
        Place {
            name: if name.is_empty() {
                "/".into()
            } else {
                name.into()
            },
            free_bytes: free_space(&root),
            path: text,
            kind: PlaceKind::Drive,
        }
    }));
    places
}

#[cfg(test)]
mod tests {
    use super::*;

    fn folders(home: Option<PathBuf>) -> KnownFolders {
        KnownFolders {
            home,
            desktop: None,
            documents: None,
            downloads: None,
            pictures: None,
            music: None,
            videos: None,
        }
    }

    #[test]
    fn this_pc_comes_first_then_existing_folders_then_drives() {
        let home = tempfile::tempdir().expect("tempdir");
        let places = build_places(
            folders(Some(home.path().to_path_buf())),
            vec![PathBuf::from("C:\\"), PathBuf::from("D:\\")],
        );
        let names: Vec<&str> = places.iter().map(|place| place.name.as_str()).collect();
        assert_eq!(names, ["This PC", "Home", "C:", "D:"]);
        assert_eq!(places[0].kind, PlaceKind::ThisPc);
        assert_eq!(places[2].path, "C:\\");
    }

    #[test]
    fn folders_that_do_not_exist_are_left_out() {
        let places = build_places(
            folders(Some(PathBuf::from("C:/definitely/not/here"))),
            vec![],
        );
        assert_eq!(places.len(), 1);
    }

    #[test]
    fn a_drive_listed_under_this_pc_opens_its_root() {
        assert_eq!(resolve_path("This PC/C:"), PathBuf::from("C:\\"));
        assert_eq!(resolve_path("This PC\\d:"), PathBuf::from("d:\\"));
    }

    #[test]
    fn other_paths_are_not_rewritten() {
        assert_eq!(resolve_path("C:\\Users"), PathBuf::from("C:\\Users"));
        assert_eq!(
            resolve_path("This PC/notadrive"),
            PathBuf::from("This PC/notadrive")
        );
        assert_eq!(resolve_path("This PC"), PathBuf::from("This PC"));
    }

    #[test]
    fn recognizes_the_drives_view() {
        assert!(is_this_pc("This PC"));
        assert!(!is_this_pc("C:\\"));
    }

    #[cfg(windows)]
    #[test]
    fn finds_at_least_the_system_drive() {
        let roots = drive_roots();
        assert!(!roots.is_empty());
        assert!(roots.iter().all(|root| is_drive_root(root)));
    }

    #[cfg(windows)]
    #[test]
    fn a_folder_is_not_a_drive_root() {
        assert!(!is_drive_root(Path::new("C:\\Users")));
    }
}
