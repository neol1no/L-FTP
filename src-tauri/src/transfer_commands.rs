use std::path::Path;
use std::sync::Arc;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::time::timeout;

use crate::error::AppError;
use crate::ftp::session::FtpSession;
use crate::state::AppState;
use crate::transfers::model::{Direction, EventSink, Job, ProgressUpdate, TransferInfo};
use crate::transfers::plan::{
    plan_download, plan_upload, prepare_jobs, ConflictInfo, EntrySpec, Plan, Resolution,
};
use crate::transfers::queue_store::SavedTransfer;

const PLANNING_TIMEOUT: Duration = Duration::from_secs(600);

/// Sends engine events to the window.
pub struct WindowEvents {
    pub app: AppHandle,
}

impl EventSink for WindowEvents {
    fn updated(&self, info: &TransferInfo) {
        let _ = self.app.emit("transfer-updated", info);
        if let Some(state) = self.app.try_state::<AppState>() {
            let _ = state.queue.save(&state.engine.unfinished());
        }
    }

    fn progress(&self, updates: &[ProgressUpdate]) {
        let _ = self.app.emit("transfer-progress", updates);
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanSummary {
    plan_id: String,
    file_count: usize,
    total_bytes: u64,
    conflicts: Vec<ConflictInfo>,
}

/// Works out which files a transfer would move and which would replace
/// something. Nothing is changed until `start_transfer_plan`.
#[tauri::command]
pub async fn plan_transfer(
    state: State<'_, AppState>,
    session_id: String,
    direction: Direction,
    source_folder: String,
    target_folder: String,
    entries: Vec<EntrySpec>,
) -> Result<PlanSummary, AppError> {
    let params = state.session(&session_id)?.params.clone();
    let planning = async {
        let mut session = FtpSession::connect((*params).clone()).await?;
        let planned = match direction {
            Direction::Upload => {
                let (items, remote_dirs) = plan_upload(
                    &mut session,
                    Path::new(&source_folder),
                    &target_folder,
                    &entries,
                )
                .await?;
                (items, Vec::new(), remote_dirs)
            }
            Direction::Download => {
                let (items, local_dirs) = plan_download(
                    &mut session,
                    &source_folder,
                    Path::new(&target_folder),
                    &entries,
                )
                .await?;
                (items, local_dirs, Vec::new())
            }
        };
        session.disconnect().await;
        Ok::<_, AppError>(planned)
    };
    let (items, local_dirs, remote_dirs) = timeout(PLANNING_TIMEOUT, planning)
        .await
        .map_err(|_| AppError::Network("Preparing the transfer took too long.".into()))??;

    let plan = Plan {
        session_id,
        direction,
        params: Arc::clone(&params),
        local_dirs,
        remote_dirs,
        items,
    };
    let summary = PlanSummary {
        file_count: plan.items.len(),
        total_bytes: plan.total_bytes(),
        conflicts: plan.conflicts(),
        plan_id: String::new(),
    };
    Ok(PlanSummary {
        plan_id: state.store_plan(plan),
        ..summary
    })
}

/// Starts a planned transfer. `resolutions` answers the plan's conflicts in order.
#[tauri::command]
pub async fn start_transfer_plan(
    state: State<'_, AppState>,
    plan_id: String,
    resolutions: Vec<Resolution>,
) -> Result<Vec<u64>, AppError> {
    let plan = state.take_plan(&plan_id).ok_or_else(|| {
        AppError::InvalidInput("This transfer is no longer available. Start it again.".into())
    })?;
    let jobs = prepare_jobs(&plan, &resolutions).await?;
    Ok(state.engine.enqueue(jobs))
}

#[tauri::command]
pub fn discard_transfer_plan(state: State<'_, AppState>, plan_id: String) {
    state.take_plan(&plan_id);
}

#[tauri::command]
pub fn list_transfers(state: State<'_, AppState>) -> Vec<TransferInfo> {
    state.engine.snapshot()
}

#[tauri::command]
pub fn pause_transfer(state: State<'_, AppState>, id: u64) {
    state.engine.pause(id);
}

#[tauri::command]
pub fn resume_transfer(state: State<'_, AppState>, id: u64) {
    state.engine.resume(id);
}

#[tauri::command]
pub fn cancel_transfer(state: State<'_, AppState>, id: u64) {
    state.engine.cancel(id);
}

#[tauri::command]
pub fn retry_transfer(state: State<'_, AppState>, id: u64) {
    state.engine.retry(id);
}

#[tauri::command]
pub fn pause_all_transfers(state: State<'_, AppState>) {
    state.engine.pause_all();
}

#[tauri::command]
pub fn resume_all_transfers(state: State<'_, AppState>) {
    state.engine.resume_all();
}

#[tauri::command]
pub fn clear_finished_transfers(state: State<'_, AppState>) {
    state.engine.clear_finished();
}

/// Transfers left over from the last run for one server.
#[tauri::command]
pub fn list_saved_transfers(state: State<'_, AppState>, server_id: String) -> Vec<SavedTransfer> {
    state.queue.waiting_for(&server_id)
}

/// Starts the left-over transfers of the server this connection is to.
#[tauri::command]
pub fn resume_saved_transfers(
    state: State<'_, AppState>,
    session_id: String,
) -> Result<usize, AppError> {
    let params = state.session(&session_id)?.params.clone();
    let jobs: Vec<Job> = state
        .queue
        .take_for(&params.server_id)
        .into_iter()
        .map(|saved| Job {
            session_id: session_id.clone(),
            params: Arc::clone(&params),
            direction: saved.direction,
            local_path: saved.local_path,
            remote_path: saved.remote_path,
            name: saved.name,
            destination: saved.destination,
            bytes_total: saved.bytes_total,
        })
        .collect();
    let count = jobs.len();
    state.engine.enqueue_saved(jobs);
    Ok(count)
}

#[tauri::command]
pub fn discard_saved_transfers(
    state: State<'_, AppState>,
    server_id: String,
) -> Result<(), AppError> {
    state.queue.take_for(&server_id);
    state.queue.save(&state.engine.unfinished())
}
