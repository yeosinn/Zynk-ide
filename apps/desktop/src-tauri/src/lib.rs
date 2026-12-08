mod cmd_util;
mod db;
mod extensions;
mod github_git;
mod http_client;
mod lsp;
mod mcp;
mod preview_server;
mod pty;
mod recent;
mod runner;
mod search;
mod ssh_remote;
mod timemachine;
mod windows_shell;
mod workspace;

use serde::Serialize;
use std::ffi::OsString;
use std::sync::Mutex;
use tauri::{Emitter, Manager};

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
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.show();
                let _ = w.set_focus();
            }
            let os_args: Vec<OsString> = argv.into_iter().map(OsString::from).collect();
            if let Some(target) = windows_shell::extract_launch_target_from_args(os_args) {
                if let Some(pending) = app.try_state::<windows_shell::PendingLaunchTarget>() {
                    if let Ok(mut guard) = pending.0.lock() {
                        *guard = Some(target.clone());
                    }
                }
                let _ = app.emit("zynk-open-target", target);
            }
        }))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            let conn = db::init_database(app.handle())?;
            let initial_target = windows_shell::extract_launch_target_from_args(std::env::args_os());
            app.manage(db::DbState(Mutex::new(conn)));
            app.manage(windows_shell::PendingLaunchTarget(Mutex::new(initial_target)));
            app.manage(runner::ProcessState(Mutex::new(None)));
            app.manage(preview_server::PreviewServerState(Mutex::new(None)));
            app.manage(ssh_remote::SshSessionState(Mutex::new(None)));
            app.manage(pty::PtyState(Mutex::new(std::collections::HashMap::new())));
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
                if let Some(pty_state) = window.try_state::<pty::PtyState>() {
                    pty::kill_all_ptys(&pty_state);
                }
                if let Some(ssh_state) = window.try_state::<ssh_remote::SshSessionState>() {
                    ssh_state.close_all();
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
            workspace::rename_workspace_entry,
            workspace::move_workspace_entry,
            workspace::delete_workspace_entry,
            workspace::create_project_from_template,
            workspace::git_workspace_status,
            workspace::git_init_and_commit,
            workspace::scan_workspace_extensions,
            workspace::save_ai_checkpoint,
            search::search_workspace_files,
            search::load_workspace_ts_context,
            search::load_workspace_snippets,
            search::git_file_diff,
            recent::db_record_recent_workspace,
            recent::db_list_recent_workspaces,
            recent::db_remove_recent_workspace,
            pty::pty_spawn,
            pty::pty_write,
            pty::pty_resize,
            pty::pty_kill,
            mcp::mcp_list_servers,
            mcp::mcp_list_tools,
            mcp::mcp_call_tool,
            github_git::git_clone_repo,
            github_git::git_pull_repo,
            github_git::git_push_repo,
            github_git::git_list_branches,
            github_git::git_checkout_branch,
            github_git::git_stash_action,
            github_git::git_stage_file,
            github_git::git_discard_file,
            github_git::git_commit_history,
            github_git::git_commit_diff,
            github_git::git_commit_files,
            github_git::git_commit_file_diff,
            github_git::git_init_recommended,
            github_git::git_ahead_behind,
            github_git::git_fetch_repo,
            github_git::github_create_repo,
            github_git::git_get_identity,
            github_git::git_set_identity,
            github_git::github_verify_pat,
            github_git::github_list_user_repos,
            preview_server::preview_start_server,
            ssh_remote::ssh_test_connection,
            ssh_remote::ssh_disconnect_session,
            ssh_remote::ssh_list_dir,
            ssh_remote::ssh_read_file,
            ssh_remote::ssh_write_file,
            ssh_remote::ssh_create_entry,
            ssh_remote::ssh_rename_entry,
            ssh_remote::ssh_delete_entry,
            db::db_list_ssh_profiles,
            db::db_save_ssh_profile,
            db::db_delete_ssh_profile,
            extensions::ext_list_installed,
            extensions::ext_install_package,
            extensions::ext_uninstall_package,
            extensions::ext_create_scaffold,
            extensions::ext_scan_global_antigravity,
            timemachine::tm_save_snapshot,
            timemachine::tm_list_snapshots,
            timemachine::tm_read_snapshot,
            lsp::lsp_detect_servers,
            lsp::lsp_document_symbols,
            http_client::http_send_request,
            runner::run_js_sandbox,
            runner::run_mission_tests,
            runner::run_workspace_file,
            runner::run_terminal_command,
            runner::start_long_process,
            runner::stop_long_process,
            runner::detect_toolchains,
            windows_shell::take_launch_target,
            windows_shell::get_windows_context_menu_status,
            windows_shell::set_windows_context_menu
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
