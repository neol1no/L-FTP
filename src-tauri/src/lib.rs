pub mod entry;
pub mod error;
pub mod ftp;
pub mod local;
pub mod servers;
mod window;

/// Starts the Tauri application and blocks until the last window closes.
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            window::minimize_window,
            window::toggle_maximize_window,
            window::close_window,
            window::start_window_drag,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
