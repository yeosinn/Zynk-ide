mod db;
mod runner;
mod workspace;

use serde::Serialize;
use std::sync::Mutex;
use tauri::Manager;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    version: String,
    os: String,
    runtime: Option<String>,
}

#[tauri::command]
fn get_app_info() -> AppInfo {
    AppInfo {
        version: env!("CARGO_PKG_VERSION").to_string(),
        os: std::env::consts::OS.to_string(),
        runtime: runner::detect_js_runtime(),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let conn = db::init_database(app.handle())?;
            app.manage(db::DbState(Mutex::new(conn)));
            app.manage(runner::ProcessState(Mutex::new(None)));
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::Destroyed = event {
                if let Some(proc_state) = window.try_state::<runner::ProcessState>() {
                    if let Ok(mut guard) = proc_state.0.lock() {
                        if let Some(mut child) = guard.take() {
                            let _ = child.kill();
                            let _ = child.wait();
                        }
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_app_info,
            db::db_load_snapshot,
            db::db_save_mission_progress,
            db::db_save_mission_note,
            db::db_save_setting,
            db::db_save_auth,
            workspace::pick_workspace_folder,
            workspace::list_workspace_tree,
            workspace::read_workspace_file,
            workspace::write_workspace_file,
            workspace::create_workspace_entry,
            workspace::delete_workspace_entry,
            workspace::create_project_from_template,
            workspace::git_workspace_status,
            workspace::git_init_and_commit,
            workspace::scan_workspace_extensions,
            workspace::save_ai_checkpoint,
            runner::run_js_sandbox,
            runner::run_mission_tests,
            runner::run_workspace_file,
            runner::run_terminal_command,
            runner::start_long_process,
            runner::stop_long_process
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
