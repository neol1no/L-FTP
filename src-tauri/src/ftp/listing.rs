use std::time::UNIX_EPOCH;

use serde::Serialize;
use suppaftp::list::{File, ListParser, ParseResult};

use super::validate::validate_entry_name;

/// One row of a directory listing, already checked for unsafe names.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteEntry {
    pub name: String,
    pub is_directory: bool,
    pub size: Option<u64>,
    /// Milliseconds since the Unix epoch, when the server reported a date.
    pub modified_ms: Option<i64>,
}

#[derive(Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Listing {
    pub entries: Vec<RemoteEntry>,
    /// Entries dropped because the server sent an unsafe or unparsable name.
    pub skipped: usize,
}

#[derive(Debug, Clone, Copy)]
pub enum ListFormat {
    Mlsd,
    /// Output of `LIST`, which has no standard format. POSIX `ls -l` and the
    /// DOS style are the two that servers use in practice.
    List,
}

/// Turns raw listing lines into entries. A line that cannot be parsed, or
/// whose name fails validation, is counted in `skipped` and never shown.
pub fn parse_listing(lines: &[String], format: ListFormat) -> Listing {
    let mut listing = Listing::default();
    for line in lines.iter().filter(|line| !line.trim().is_empty()) {
        let parsed = match format {
            ListFormat::Mlsd => ListParser::parse_mlsd(line),
            ListFormat::List => parse_list_line(line),
        };
        match parsed.ok().and_then(into_entry) {
            Some(Some(entry)) => listing.entries.push(entry),
            Some(None) => {}
            None => listing.skipped += 1,
        }
    }
    listing
}

fn parse_list_line(line: &str) -> ParseResult<File> {
    ListParser::parse_posix(line).or_else(|_| ListParser::parse_dos(line))
}

/// `Some(None)` is a valid line that is not an entry, such as `.` or `..`.
fn into_entry(file: File) -> Option<Option<RemoteEntry>> {
    let name = file.name();
    if name == "." || name == ".." {
        return Some(None);
    }
    validate_entry_name(name).ok()?;
    let modified_ms = file
        .modified()
        .duration_since(UNIX_EPOCH)
        .ok()
        .filter(|elapsed| !elapsed.is_zero())
        .and_then(|elapsed| i64::try_from(elapsed.as_millis()).ok());
    let is_directory = file.is_directory();
    Some(Some(RemoteEntry {
        name: name.to_string(),
        is_directory,
        size: (!is_directory).then(|| u64::try_from(file.size()).unwrap_or(0)),
        modified_ms,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn lines(text: &[&str]) -> Vec<String> {
        text.iter().map(ToString::to_string).collect()
    }

    #[test]
    fn parses_mlsd_files_and_folders() {
        let listing = parse_listing(
            &lines(&[
                "type=dir;modify=20251118101500; assets",
                "type=file;size=7168;modify=20251118101500; index.html",
            ]),
            ListFormat::Mlsd,
        );
        assert_eq!(listing.skipped, 0);
        assert_eq!(listing.entries.len(), 2);
        assert!(listing.entries[0].is_directory);
        assert_eq!(listing.entries[0].size, None);
        assert_eq!(listing.entries[1].name, "index.html");
        assert_eq!(listing.entries[1].size, Some(7168));
        assert!(listing.entries[1].modified_ms.is_some());
    }

    #[test]
    fn parses_mlsd_entry_without_a_size() {
        let listing = parse_listing(
            &lines(&["type=file;modify=20251118101500; notes.txt"]),
            ListFormat::Mlsd,
        );
        assert_eq!(listing.entries.len(), 1);
        assert_eq!(listing.entries[0].size, Some(0));
    }

    #[test]
    fn drops_current_and_parent_entries_without_counting_them() {
        let listing = parse_listing(
            &lines(&[
                "type=cdir;modify=20251118101500; .",
                "type=pdir;modify=20251118101500; ..",
                "type=file;size=1; a.txt",
            ]),
            ListFormat::Mlsd,
        );
        assert_eq!(listing.entries.len(), 1);
        assert_eq!(listing.skipped, 0);
    }

    #[test]
    fn parses_posix_list_lines() {
        let listing = parse_listing(
            &lines(&[
                "drwxr-xr-x 2 user group 4096 Nov 18 10:15 assets",
                "-rw-r--r-- 1 user group 7168 Nov 18 10:15 index.html",
            ]),
            ListFormat::List,
        );
        assert_eq!(listing.entries.len(), 2);
        assert!(listing.entries[0].is_directory);
        assert_eq!(listing.entries[1].size, Some(7168));
    }

    #[test]
    fn parses_dos_list_lines() {
        let listing = parse_listing(
            &lines(&[
                "11-18-25  10:15AM       <DIR>          assets",
                "11-18-25  10:15AM                 7168 index.html",
            ]),
            ListFormat::List,
        );
        assert_eq!(listing.entries.len(), 2);
        assert!(listing.entries[0].is_directory);
        assert_eq!(listing.entries[1].size, Some(7168));
    }

    #[test]
    fn counts_unparsable_lines_as_skipped() {
        let listing = parse_listing(
            &lines(&["total 12", "-rw-r--r-- 1 u g 5 Nov 18 10:15 ok.txt"]),
            ListFormat::List,
        );
        assert_eq!(listing.entries.len(), 1);
        assert_eq!(listing.skipped, 1);
    }

    #[test]
    fn ignores_blank_lines() {
        let listing = parse_listing(&lines(&["", "  "]), ListFormat::List);
        assert_eq!(listing, Listing::default());
    }

    #[test]
    fn skips_entries_with_unsafe_names() {
        let listing = parse_listing(
            &lines(&[
                "type=file;size=1; ../escape.txt",
                "type=file;size=1; sub/escape.txt",
                "type=file;size=1; CON",
                "type=file;size=1; fine.txt",
            ]),
            ListFormat::Mlsd,
        );
        assert_eq!(listing.skipped, 3);
        assert_eq!(listing.entries.len(), 1);
        assert_eq!(listing.entries[0].name, "fine.txt");
    }
}
