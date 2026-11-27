use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use super::json_file;
use super::model::{ServerConfig, ServerInput};
use crate::error::AppError;

#[derive(Debug, Default, Serialize, Deserialize)]
struct StoredServers {
    servers: Vec<ServerConfig>,
}

/// Saved servers in a JSON file. Passwords are not part of it.
pub struct ServerStore {
    path: PathBuf,
}

impl ServerStore {
    pub fn new(path: PathBuf) -> Self {
        Self { path }
    }

    pub fn list(&self) -> Result<Vec<ServerConfig>, AppError> {
        Ok(json_file::read::<StoredServers>(&self.path)?.servers)
    }

    pub fn find(&self, id: &str) -> Result<ServerConfig, AppError> {
        self.list()?
            .into_iter()
            .find(|server| server.id == id)
            .ok_or_else(|| AppError::InvalidInput("That server no longer exists.".to_string()))
    }

    /// Creates the server, or replaces the one with the same id.
    pub fn save(&self, input: ServerInput) -> Result<ServerConfig, AppError> {
        input.validate()?;
        let mut stored = json_file::read::<StoredServers>(&self.path)?;
        let id = input
            .id
            .clone()
            .filter(|id| !id.is_empty())
            .unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
        let config = input.into_config(id);
        match stored.servers.iter_mut().find(|s| s.id == config.id) {
            Some(existing) => *existing = config.clone(),
            None => stored.servers.push(config.clone()),
        }
        json_file::write(&self.path, &stored)?;
        Ok(config)
    }

    pub fn delete(&self, id: &str) -> Result<(), AppError> {
        let mut stored = json_file::read::<StoredServers>(&self.path)?;
        stored.servers.retain(|server| server.id != id);
        json_file::write(&self.path, &stored)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::servers::model::sample_input;

    fn store() -> (tempfile::TempDir, ServerStore) {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = ServerStore::new(directory.path().join("servers.json"));
        (directory, store)
    }

    #[test]
    fn starts_empty() {
        let (_directory, store) = store();
        assert!(store.list().expect("list").is_empty());
    }

    #[test]
    fn saves_a_new_server_with_a_generated_id() {
        let (_directory, store) = store();
        let saved = store.save(sample_input()).expect("save");
        assert!(!saved.id.is_empty());
        assert_eq!(store.list().expect("list"), vec![saved]);
    }

    #[test]
    fn saving_with_an_existing_id_updates_in_place() {
        let (_directory, store) = store();
        let saved = store.save(sample_input()).expect("save");
        let renamed = store
            .save(ServerInput {
                id: Some(saved.id.clone()),
                name: "Renamed".into(),
                ..sample_input()
            })
            .expect("update");
        let all = store.list().expect("list");
        assert_eq!(all.len(), 1);
        assert_eq!(all[0].name, "Renamed");
        assert_eq!(all[0].id, renamed.id);
    }

    #[test]
    fn deletes_a_server() {
        let (_directory, store) = store();
        let saved = store.save(sample_input()).expect("save");
        store.delete(&saved.id).expect("delete");
        assert!(store.list().expect("list").is_empty());
    }

    #[test]
    fn refuses_to_save_invalid_input() {
        let (_directory, store) = store();
        let result = store.save(ServerInput {
            host: String::new(),
            ..sample_input()
        });
        assert!(result.is_err());
        assert!(store.list().expect("list").is_empty());
    }

    #[test]
    fn the_file_never_contains_a_password_field() {
        let (directory, store) = store();
        store.save(sample_input()).expect("save");
        let text = std::fs::read_to_string(directory.path().join("servers.json")).expect("read");
        assert!(!text.to_lowercase().contains("password"));
    }

    #[test]
    fn find_reports_an_unknown_id() {
        let (_directory, store) = store();
        assert!(store.find("missing").is_err());
    }
}
