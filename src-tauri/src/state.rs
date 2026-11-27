use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use tauri::async_runtime::JoinHandle;

use crate::error::AppError;
use crate::ftp::session::FtpSession;
use crate::servers::store::ServerStore;
use crate::servers::trust::TrustStore;

/// One open connection and the task that keeps it alive.
pub struct SessionHandle {
    pub session: tokio::sync::Mutex<FtpSession>,
    keepalive: Mutex<Option<JoinHandle<()>>>,
}

impl SessionHandle {
    pub fn new(session: FtpSession) -> Self {
        Self {
            session: tokio::sync::Mutex::new(session),
            keepalive: Mutex::new(None),
        }
    }

    pub fn set_keepalive(&self, task: JoinHandle<()>) {
        if let Ok(mut slot) = self.keepalive.lock() {
            *slot = Some(task);
        }
    }

    pub fn stop_keepalive(&self) {
        if let Ok(mut slot) = self.keepalive.lock() {
            if let Some(task) = slot.take() {
                task.abort();
            }
        }
    }
}

pub struct AppState {
    pub servers: ServerStore,
    pub trust: TrustStore,
    sessions: Mutex<HashMap<String, Arc<SessionHandle>>>,
}

impl AppState {
    pub fn new(config_folder: PathBuf) -> Self {
        Self {
            servers: ServerStore::new(config_folder.join("servers.json")),
            trust: TrustStore::new(config_folder.join("trusted_certificates.json")),
            sessions: Mutex::new(HashMap::new()),
        }
    }

    pub fn add_session(&self, handle: Arc<SessionHandle>) -> String {
        let id = uuid::Uuid::new_v4().to_string();
        if let Ok(mut sessions) = self.sessions.lock() {
            sessions.insert(id.clone(), handle);
        }
        id
    }

    pub fn session(&self, id: &str) -> Result<Arc<SessionHandle>, AppError> {
        self.sessions
            .lock()
            .ok()
            .and_then(|sessions| sessions.get(id).cloned())
            .ok_or(AppError::SessionNotFound)
    }

    pub fn remove_session(&self, id: &str) -> Option<Arc<SessionHandle>> {
        self.sessions.lock().ok()?.remove(id)
    }
}
