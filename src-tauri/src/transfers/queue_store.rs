//! Transfers that were not finished when the app closed. Only what is needed
//! to start them again is kept. Passwords are never part of it: a saved
//! transfer runs on the connection the user opens to the same server.

use std::path::PathBuf;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};

use super::model::Direction;
use crate::error::AppError;
use crate::servers::json_file;

const MAX_SAVED: usize = 5000;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedTransfer {
    pub server_id: String,
    pub direction: Direction,
    pub local_path: PathBuf,
    pub remote_path: String,
    pub name: String,
    pub destination: String,
    pub bytes_total: u64,
}

impl SavedTransfer {
    /// The file is edited by hand now and then, so a line that is not usable is dropped.
    fn is_usable(&self) -> bool {
        let clean = |text: &str| !text.is_empty() && !text.chars().any(char::is_control);
        clean(&self.server_id)
            && clean(&self.remote_path)
            && clean(&self.name)
            && !self.local_path.as_os_str().is_empty()
    }
}

/// The saved transfers on disk, plus the ones that wait for their server to connect.
pub struct QueueStore {
    path: PathBuf,
    waiting: Mutex<Vec<SavedTransfer>>,
}

impl QueueStore {
    pub fn new(path: PathBuf) -> Self {
        Self {
            path,
            waiting: Mutex::new(Vec::new()),
        }
    }

    /// Reads the file left by the last run. A damaged file starts an empty queue.
    pub fn load(&self) {
        let saved: Vec<SavedTransfer> = json_file::read(&self.path).unwrap_or_default();
        if let Ok(mut waiting) = self.waiting.lock() {
            *waiting = saved
                .into_iter()
                .filter(SavedTransfer::is_usable)
                .take(MAX_SAVED)
                .collect();
        }
    }

    /// Writes the running queue together with the transfers still waiting.
    pub fn save(&self, running: &[SavedTransfer]) -> Result<(), AppError> {
        let waiting = self
            .waiting
            .lock()
            .map(|list| list.clone())
            .unwrap_or_default();
        let all: Vec<&SavedTransfer> = running.iter().chain(waiting.iter()).collect();
        if all.is_empty() && !self.path.exists() {
            return Ok(());
        }
        json_file::write(&self.path, &all)
    }

    pub fn waiting_for(&self, server_id: &str) -> Vec<SavedTransfer> {
        self.waiting
            .lock()
            .map(|list| {
                list.iter()
                    .filter(|saved| saved.server_id == server_id)
                    .cloned()
                    .collect()
            })
            .unwrap_or_default()
    }

    /// Removes and returns the transfers waiting for one server.
    pub fn take_for(&self, server_id: &str) -> Vec<SavedTransfer> {
        let Ok(mut list) = self.waiting.lock() else {
            return Vec::new();
        };
        let (taken, kept) = list
            .drain(..)
            .partition(|saved| saved.server_id == server_id);
        *list = kept;
        taken
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn saved(server: &str, name: &str) -> SavedTransfer {
        SavedTransfer {
            server_id: server.into(),
            direction: Direction::Download,
            local_path: PathBuf::from("out").join(name),
            remote_path: format!("/{name}"),
            name: name.into(),
            destination: "out".into(),
            bytes_total: 10,
        }
    }

    #[test]
    fn saved_transfers_come_back_per_server() {
        let folder = tempfile::tempdir().expect("tempdir");
        let path = folder.path().join("queue.json");
        let first = QueueStore::new(path.clone());
        first
            .save(&[saved("a", "one.txt"), saved("b", "two.txt")])
            .expect("save");

        let second = QueueStore::new(path);
        second.load();

        assert_eq!(second.waiting_for("a"), vec![saved("a", "one.txt")]);
        assert_eq!(second.take_for("b"), vec![saved("b", "two.txt")]);
        assert!(second.waiting_for("b").is_empty());
        assert_eq!(second.waiting_for("a").len(), 1);
    }

    #[test]
    fn lines_with_control_characters_are_dropped() {
        let folder = tempfile::tempdir().expect("tempdir");
        let path = folder.path().join("queue.json");
        let mut bad = saved("a", "x");
        bad.remote_path = "/x
y"
        .into();
        QueueStore::new(path.clone())
            .save(&[bad, saved("a", "ok.txt")])
            .expect("save");

        let store = QueueStore::new(path);
        store.load();

        assert_eq!(store.waiting_for("a"), vec![saved("a", "ok.txt")]);
    }

    #[test]
    fn a_missing_or_damaged_file_gives_an_empty_queue() {
        let folder = tempfile::tempdir().expect("tempdir");
        let path = folder.path().join("queue.json");
        std::fs::write(&path, "{broken").expect("write");
        let store = QueueStore::new(path);
        store.load();
        assert!(store.waiting_for("a").is_empty());
    }
}
