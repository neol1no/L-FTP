use tauri::State;

use crate::error::AppError;
use crate::settings::Settings;
use crate::state::AppState;

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> Result<Settings, AppError> {
    state.settings.load()
}

#[derive(serde::Serialize)]
pub struct TrustedCertificate {
    /// `host:port`.
    pub host: String,
    pub fingerprint: String,
}

#[tauri::command]
pub fn list_trusted_certificates(
    state: State<'_, AppState>,
) -> Result<Vec<TrustedCertificate>, AppError> {
    Ok(state
        .trust
        .all()?
        .into_iter()
        .map(|(host, fingerprint)| TrustedCertificate { host, fingerprint })
        .collect())
}

#[tauri::command]
pub fn forget_certificate(
    state: State<'_, AppState>,
    host: String,
    port: u16,
) -> Result<(), AppError> {
    state.trust.forget(&host, port)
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
