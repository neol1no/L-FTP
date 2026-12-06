use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use tauri::async_runtime::JoinHandle;

use crate::error::AppError;
use crate::ftp::session::{ConnectParams, FtpSession};
use crate::servers::store::ServerStore;
use crate::servers::trust::TrustStore;
use crate::settings::SettingsStore;
use crate::terminal::Terminal;
use crate::transfers::engine::TransferEngine;
use crate::transfers::plan::Plan;
use crate::transfers::queue_store::QueueStore;

/// One open connection and the task that keeps it alive.
pub struct SessionHandle {
    pub session: tokio::sync::Mutex<FtpSession>,
    /// What transfers need to open their own connections to the same server.
    pub params: Arc<ConnectParams>,
    keepalive: Mutex<Option<JoinHandle<()>>>,
}

impl SessionHandle {
    pub fn new(session: FtpSession, params: Arc<ConnectParams>) -> Self {
        Self {
            session: tokio::sync::Mutex::new(session),
            params,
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
    pub settings: SettingsStore,
    pub engine: TransferEngine,
    pub queue: QueueStore,
    pub terminal: Mutex<Option<Terminal>>,
    plans: Mutex<HashMap<String, Plan>>,
    sessions: Mutex<HashMap<String, Arc<SessionHandle>>>,
}

impl AppState {
    pub fn new(config_folder: PathBuf, engine: TransferEngine) -> Self {
        Self {
            engine,
            queue: QueueStore::new(config_folder.join("queue.json")),
            terminal: Mutex::new(None),
            plans: Mutex::new(HashMap::new()),
            servers: ServerStore::new(config_folder.join("servers.json")),
            trust: TrustStore::new(config_folder.join("trusted_certificates.json")),
            settings: SettingsStore::new(config_folder.join("settings.json")),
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

    pub fn store_plan(&self, plan: Plan) -> String {
        let id = uuid::Uuid::new_v4().to_string();
        if let Ok(mut plans) = self.plans.lock() {
            plans.insert(id.clone(), plan);
        }
        id
    }

    pub fn take_plan(&self, id: &str) -> Option<Plan> {
        self.plans.lock().ok()?.remove(id)
    }

    /// Ends the shell. Called when the app closes so no process is left behind.
    pub fn stop_terminal(&self) {
        let mut slot = self
            .terminal
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        if let Some(mut terminal) = slot.take() {
            terminal.kill();
        }
    }
}
