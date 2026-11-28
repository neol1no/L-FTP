use std::path::Path;

use tauri::ipc::{Channel, InvokeResponseBody};
use tauri::{AppHandle, Emitter, State};

use crate::error::AppError;
use crate::state::AppState;
use crate::terminal::Terminal;

fn with_terminal<T>(
    state: &AppState,
    action: impl FnOnce(&mut Terminal) -> Result<T, AppError>,
) -> Result<T, AppError> {
    let mut slot = state
        .terminal
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    match slot.as_mut() {
        Some(terminal) => action(terminal),
        None => Err(AppError::InvalidInput(
            "The terminal is not running.".into(),
        )),
    }
}

/// Starts the shell, replacing a running one. Output arrives as raw bytes on
/// `output`; the window hears `terminal-exit` when the shell ends.
#[tauri::command]
pub fn terminal_start(
    app: AppHandle,
    state: State<'_, AppState>,
    folder: String,
    columns: u16,
    rows: u16,
    output: Channel<InvokeResponseBody>,
) -> Result<(), AppError> {
    let terminal = Terminal::start(
        Path::new(&folder),
        columns,
        rows,
        move |bytes| {
            let _ = output.send(InvokeResponseBody::Raw(bytes));
        },
        move || {
            let _ = app.emit("terminal-exit", ());
        },
    )?;
    let mut slot = state
        .terminal
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    *slot = Some(terminal);
    Ok(())
}

/// Sends what the user typed in the terminal to the shell.
#[tauri::command]
pub fn terminal_write(state: State<'_, AppState>, data: String) -> Result<(), AppError> {
    with_terminal(&state, |terminal| terminal.write(data.as_bytes()))
}

#[tauri::command]
pub fn terminal_resize(
    state: State<'_, AppState>,
    columns: u16,
    rows: u16,
) -> Result<(), AppError> {
    with_terminal(&state, |terminal| terminal.resize(columns, rows))
}
