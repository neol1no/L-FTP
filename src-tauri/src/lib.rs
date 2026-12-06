mod commands;
pub mod console;
mod console_commands;
pub mod drop_target;
pub mod edit;
pub mod entry;
pub mod error;
mod file_commands;
pub mod file_ops;
pub mod ftp;
pub mod local;
pub mod places;
pub mod search;
pub mod servers;
pub mod settings;
mod settings_commands;
mod state;
pub mod terminal;
mod terminal_commands;
mod transfer_commands;
pub mod transfers;
pub mod updates;
mod window;

use std::sync::Arc;

use tauri::Manager;
use transfers::engine::TransferEngine;

const DEFAULT_CONCURRENT_TRANSFERS: usize = 2;

/// Starts the Tauri application and blocks until the last window closes.
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let config_folder = app.path().app_config_dir()?;
            let events = Arc::new(transfer_commands::WindowEvents {
                app: app.handle().clone(),
            });
            let engine = TransferEngine::new(events, DEFAULT_CONCURRENT_TRANSFERS);
            let state = state::AppState::new(config_folder, engine);
            state.queue.load();
            edit::clear_edit_folder();
            // A damaged settings file must not stop the app from opening.
            if let Ok(settings) = state.settings.load() {
                state.engine.apply_settings(&settings);
            }
            app.manage(state);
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
            commands::filezilla_sites_path,
            commands::import_filezilla_sites,
            commands::trust_certificate,
            commands::connect,
            commands::disconnect,
            commands::list_remote,
            commands::list_local,
            commands::list_places,
            commands::folder_under_cursor,
            updates::check_for_update,
            updates::install_update,
            settings_commands::get_settings,
            settings_commands::list_trusted_certificates,
            settings_commands::forget_certificate,
            settings_commands::save_settings,
            console_commands::run_console_command,
            terminal_commands::terminal_start,
            terminal_commands::terminal_write,
            terminal_commands::terminal_resize,
            file_commands::local_create_folder,
            file_commands::local_rename,
            file_commands::local_delete,
            file_commands::describe_local_paths,
            file_commands::remote_create_folder,
            file_commands::remote_rename,
            file_commands::remote_delete,
            file_commands::remote_chmod,
            file_commands::remote_edit,
            file_commands::local_search,
            file_commands::local_folder_size,
            file_commands::remote_search,
            file_commands::remote_folder_size,
            transfer_commands::plan_transfer,
            transfer_commands::start_transfer_plan,
            transfer_commands::discard_transfer_plan,
            transfer_commands::list_transfers,
            transfer_commands::list_saved_transfers,
            transfer_commands::resume_saved_transfers,
            transfer_commands::discard_saved_transfers,
            transfer_commands::pause_transfer,
            transfer_commands::resume_transfer,
            transfer_commands::cancel_transfer,
            transfer_commands::retry_transfer,
            transfer_commands::pause_all_transfers,
            transfer_commands::resume_all_transfers,
            transfer_commands::clear_finished_transfers,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                app.state::<state::AppState>().stop_terminal();
            }
        });
}
