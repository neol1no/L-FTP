use std::path::PathBuf;
use std::sync::Arc;

use serde::{Deserialize, Serialize};

use crate::ftp::session::ConnectParams;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Direction {
    Upload,
    Download,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum TransferStatus {
    Queued,
    Active,
    Paused,
    Done,
    Failed,
    Cancelled,
}

/// What the interface shows for one transfer.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TransferInfo {
    pub id: u64,
    pub session_id: String,
    pub direction: Direction,
    pub name: String,
    /// The folder the file is going to, for the "to ..." label.
    pub destination: String,
    pub bytes_done: u64,
    pub bytes_total: u64,
    pub bytes_per_second: u64,
    pub status: TransferStatus,
    pub error: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProgressUpdate {
    pub id: u64,
    pub bytes_done: u64,
    pub bytes_per_second: u64,
}

/// One file to move, with everything needed to open its own connection.
#[derive(Clone)]
pub struct Job {
    pub session_id: String,
    pub params: Arc<ConnectParams>,
    pub direction: Direction,
    pub local_path: PathBuf,
    pub remote_path: String,
    pub name: String,
    pub destination: String,
    pub bytes_total: u64,
}

/// Where the engine reports changes. The app sends them to the window; tests collect them.
pub trait EventSink: Send + Sync + 'static {
    fn updated(&self, info: &TransferInfo);
    fn progress(&self, updates: &[ProgressUpdate]);
}
