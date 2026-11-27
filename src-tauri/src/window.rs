//! Commands for the custom title bar. The window is undecorated, so the
//! frontend drives dragging and the minimize, maximize and close buttons
//! through these instead of being granted broad window permissions.

use tauri::WebviewWindow;

#[tauri::command]
pub fn minimize_window(window: WebviewWindow) -> tauri::Result<()> {
    window.minimize()
}

#[tauri::command]
pub fn toggle_maximize_window(window: WebviewWindow) -> tauri::Result<()> {
    if window.is_maximized()? {
        window.unmaximize()
    } else {
        window.maximize()
    }
}

#[tauri::command]
pub fn close_window(window: WebviewWindow) -> tauri::Result<()> {
    window.close()
}

#[tauri::command]
pub fn start_window_drag(window: WebviewWindow) -> tauri::Result<()> {
    window.start_dragging()
}
