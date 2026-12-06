//! Searching and measuring folders, on this computer and on a server.

use std::path::Path;

use serde::Serialize;

use crate::entry::FileEntry;
use crate::error::AppError;
use crate::ftp::session::FtpSession;
use crate::transfers::plan::join_remote;

const MAX_HITS: usize = 500;
const MAX_FOLDERS: usize = 3000;
const MAX_DEPTH: usize = 16;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Hit {
    /// The folder that holds the item.
    pub folder: String,
    pub name: String,
    pub is_directory: bool,
    pub size: Option<u64>,
}

#[derive(Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchResult {
    pub hits: Vec<Hit>,
    /// True when the search stopped early because there was too much to look through.
    pub truncated: bool,
}

#[derive(Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderSize {
    pub bytes: u64,
    pub files: u64,
    pub folders: u64,
    pub truncated: bool,
}

/// A pattern with `*` or `?` must match the whole name. Anything else matches
/// part of a name. Case does not matter.
pub fn name_matches(pattern: &str, name: &str) -> bool {
    let pattern = pattern.trim().to_lowercase();
    let name = name.to_lowercase();
    if pattern.is_empty() {
        return false;
    }
    if !pattern.contains(['*', '?']) {
        return name.contains(&pattern);
    }
    wildcard(pattern.as_bytes(), name.as_bytes())
}

fn wildcard(pattern: &[u8], name: &[u8]) -> bool {
    let (mut p, mut n) = (0, 0);
    let mut star: Option<(usize, usize)> = None;
    while n < name.len() {
        if p < pattern.len() && (pattern[p] == b'?' || pattern[p] == name[n]) {
            p += 1;
            n += 1;
        } else if p < pattern.len() && pattern[p] == b'*' {
            star = Some((p, n));
            p += 1;
        } else if let Some((star_p, star_n)) = star {
            p = star_p + 1;
            n = star_n + 1;
            star = Some((star_p, star_n + 1));
        } else {
            return false;
        }
    }
    pattern[p..].iter().all(|&byte| byte == b'*')
}

/// What to do with each item found while walking a tree.
trait Visitor {
    /// Returns false to stop the walk.
    fn accept(&mut self, folder: &str, entry: &FileEntry) -> bool;
}

struct Finder<'a> {
    pattern: &'a str,
    result: SearchResult,
}

impl Visitor for Finder<'_> {
    fn accept(&mut self, folder: &str, entry: &FileEntry) -> bool {
        if name_matches(self.pattern, &entry.name) {
            self.result.hits.push(Hit {
                folder: folder.to_string(),
                name: entry.name.clone(),
                is_directory: entry.is_directory,
                size: entry.size,
            });
        }
        self.result.hits.len() < MAX_HITS
    }
}

#[derive(Default)]
struct Sizer(FolderSize);

impl Visitor for Sizer {
    fn accept(&mut self, _: &str, entry: &FileEntry) -> bool {
        if entry.is_directory {
            self.0.folders += 1;
        } else {
            self.0.files += 1;
            self.0.bytes += entry.size.unwrap_or(0);
        }
        true
    }
}

/// The folders still to read, with how deep each one is. Both walks use it so
/// the limits are the same on this computer and on a server.
struct Frontier {
    pending: Vec<(String, usize)>,
    read: usize,
}

impl Frontier {
    fn new(root: &str) -> Self {
        Self {
            pending: vec![(root.to_string(), 0)],
            read: 0,
        }
    }

    /// The next folder to read, or None when done or over the limit.
    fn next(&mut self) -> Option<(String, usize)> {
        if self.read >= MAX_FOLDERS {
            return None;
        }
        let next = self.pending.pop()?;
        self.read += 1;
        Some(next)
    }

    fn add_subfolders(&mut self, depth: usize, subfolders: Vec<String>) {
        if depth < MAX_DEPTH {
            self.pending
                .extend(subfolders.into_iter().map(|path| (path, depth + 1)));
        }
    }

    fn left_unread(&self) -> bool {
        !self.pending.is_empty()
    }
}

fn read_local(folder: &str) -> Result<Vec<FileEntry>, AppError> {
    let local = |error: std::io::Error| AppError::Local {
        path: folder.to_string(),
        reason: error.to_string(),
    };
    let mut entries = Vec::new();
    for item in std::fs::read_dir(folder).map_err(local)? {
        let item = item.map_err(local)?;
        let Ok(kind) = item.file_type() else { continue };
        let Some(name) = item.file_name().to_str().map(str::to_string) else {
            continue;
        };
        let size = if kind.is_dir() {
            None
        } else {
            item.metadata().ok().map(|metadata| metadata.len())
        };
        entries.push(FileEntry {
            name,
            is_directory: kind.is_dir(),
            size,
            modified_ms: None,
        });
    }
    Ok(entries)
}

fn walk_local(root: &str, visitor: &mut impl Visitor) -> Result<bool, AppError> {
    let mut frontier = Frontier::new(root);
    while let Some((folder, depth)) = frontier.next() {
        let entries = match read_local(&folder) {
            Ok(entries) => entries,
            // A subfolder that cannot be read may just be off limits.
            Err(_) if depth > 0 => continue,
            Err(error) => return Err(error),
        };
        let mut subfolders = Vec::new();
        for entry in &entries {
            if !visitor.accept(&folder, entry) {
                return Ok(true);
            }
            if entry.is_directory {
                subfolders.push(Path::new(&folder).join(&entry.name).display().to_string());
            }
        }
        frontier.add_subfolders(depth, subfolders);
    }
    Ok(frontier.left_unread())
}

async fn walk_remote(
    session: &mut FtpSession,
    root: &str,
    visitor: &mut (impl Visitor + Send),
) -> Result<bool, AppError> {
    let mut frontier = Frontier::new(root);
    while let Some((folder, depth)) = frontier.next() {
        let entries = match session.list_path(Some(&folder)).await {
            Ok(listing) => listing.entries,
            Err(_) if depth > 0 => continue,
            Err(error) => return Err(error),
        };
        let mut subfolders = Vec::new();
        for entry in &entries {
            if !visitor.accept(&folder, entry) {
                return Ok(true);
            }
            if entry.is_directory {
                subfolders.push(join_remote(&folder, &entry.name));
            }
        }
        frontier.add_subfolders(depth, subfolders);
    }
    Ok(frontier.left_unread())
}

pub fn search_local(root: &str, pattern: &str) -> Result<SearchResult, AppError> {
    let mut finder = Finder {
        pattern,
        result: SearchResult::default(),
    };
    finder.result.truncated = walk_local(root, &mut finder)?;
    Ok(finder.result)
}

pub fn size_local(root: &str) -> Result<FolderSize, AppError> {
    let mut sizer = Sizer::default();
    sizer.0.truncated = walk_local(root, &mut sizer)?;
    Ok(sizer.0)
}

pub async fn search_remote(
    session: &mut FtpSession,
    root: &str,
    pattern: &str,
) -> Result<SearchResult, AppError> {
    let mut finder = Finder {
        pattern,
        result: SearchResult::default(),
    };
    finder.result.truncated = walk_remote(session, root, &mut finder).await?;
    Ok(finder.result)
}

pub async fn size_remote(session: &mut FtpSession, root: &str) -> Result<FolderSize, AppError> {
    let mut sizer = Sizer::default();
    sizer.0.truncated = walk_remote(session, root, &mut sizer).await?;
    Ok(sizer.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_part_of_a_name_or_a_whole_name_pattern() {
        assert!(name_matches("report", "Annual-Report.pdf"));
        assert!(name_matches("*.PDF", "report.pdf"));
        assert!(name_matches("r?port.*", "report.pdf"));
        assert!(!name_matches("*.pdf", "report.pdf.bak"));
        assert!(!name_matches("", "anything"));
        assert!(name_matches("a*b*c", "aXXbYYc"));
        assert!(!name_matches("a*b*c", "aXXbYY"));
    }

    #[test]
    fn finds_files_in_subfolders_and_adds_up_sizes() {
        let base = tempfile::tempdir().expect("tempdir");
        let deep = base.path().join("a").join("b");
        std::fs::create_dir_all(&deep).expect("mkdir");
        std::fs::write(base.path().join("top.log"), b"12345").expect("write");
        std::fs::write(deep.join("deep.log"), b"123").expect("write");
        std::fs::write(deep.join("keep.txt"), b"12").expect("write");
        let root = base.path().display().to_string();

        let found = search_local(&root, "*.log").expect("search");
        let mut names: Vec<_> = found.hits.iter().map(|hit| hit.name.as_str()).collect();
        names.sort_unstable();
        let size = size_local(&root).expect("size");

        assert_eq!(names, ["deep.log", "top.log"]);
        assert!(!found.truncated);
        assert_eq!((size.files, size.folders, size.bytes), (3, 2, 10));
    }

    #[test]
    fn a_missing_top_folder_is_an_error() {
        let base = tempfile::tempdir().expect("tempdir");
        let missing = base.path().join("nope").display().to_string();
        assert!(size_local(&missing).is_err());
    }
}
