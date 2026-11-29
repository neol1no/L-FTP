use tauri::State;

use crate::error::AppError;
use crate::settings::Settings;
use crate::state::AppState;

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> Result<Settings, AppError> {
    state.settings.load()
}

/// Saves the settings and applies the ones that take effect at once.
#[tauri::command]
pub fn save_settings(state: State<'_, AppState>, settings: Settings) -> Result<Settings, AppError> {
    state.settings.save(&settings)?;
    state
        .engine
        .set_concurrency(usize::from(settings.concurrent_transfers));
    state.engine.set_resume(settings.resume_transfers);
    Ok(settings)
}
