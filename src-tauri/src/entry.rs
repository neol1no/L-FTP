use serde::Serialize;

/// One row of a directory listing, local or remote.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileEntry {
    pub name: String,
    pub is_directory: bool,
    pub size: Option<u64>,
    /// Milliseconds since the Unix epoch, when the server reported a date.
    pub modified_ms: Option<i64>,
}

#[derive(Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Listing {
    pub entries: Vec<FileEntry>,
    /// Entries left out because their name was unsafe or could not be read.
    pub skipped: usize,
}
