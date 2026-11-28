use std::path::Path;

use tauri::State;

use crate::console::{execute, ConsoleContext, ConsoleOutput};
use crate::error::AppError;
use crate::state::AppState;

/// Runs one console line on a session. `local_folder` is the folder shown in
/// the local pane, where `get` saves files and `put` finds them.
#[tauri::command]
pub async fn run_console_command(
    state: State<'_, AppState>,
    session_id: String,
    line: String,
    local_folder: String,
) -> Result<ConsoleOutput, AppError> {
    let handle = state.session(&session_id)?;
    let mut session = handle.session.lock().await;
    let mut context = ConsoleContext {
        session: &mut session,
        params: &handle.params,
        engine: &state.engine,
        session_id: &session_id,
        local_folder: Path::new(&local_folder),
    };
    Ok(execute(&mut context, &line).await)
}
