mod commands;
pub mod entry;
pub mod error;
pub mod ftp;
pub mod local;
pub mod servers;
mod state;
pub mod transfers;
mod window;

use tauri::Manager;

/// Starts the Tauri application and blocks until the last window closes.
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let config_folder = app.path().app_config_dir()?;
            app.manage(state::AppState::new(config_folder));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            window::minimize_window,
            window::toggle_maximize_window,
            window::close_window,
            window::start_window_drag,
            commands::list_servers,
            commands::save_server,
            commands::delete_server,
            commands::trust_certificate,
            commands::connect,
            commands::disconnect,
            commands::list_remote,
            commands::list_local,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
