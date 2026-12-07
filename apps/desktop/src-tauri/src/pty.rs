use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};
use serde::Serialize;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::Path;
use std::sync::Mutex;
use std::thread;
use tauri::{AppHandle, Emitter, State};

pub struct PtySession {
    master: Box<dyn MasterPty + Send>,
    writer: Box<dyn Write + Send>,
    child: Box<dyn Child + Send + Sync>,
}

pub struct PtyState(pub Mutex<HashMap<String, PtySession>>);

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PtyOutputEvent {
    pub session_id: String,
    pub data: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PtyExitEvent {
    pub session_id: String,
}

fn decode_utf8_streaming(pending: &mut Vec<u8>, chunk: &[u8]) -> String {
    pending.extend_from_slice(chunk);
    match std::str::from_utf8(pending) {
        Ok(valid) => {
            let out = valid.to_string();
            pending.clear();
            out
        }
        Err(err) => {
            let valid_up_to = err.valid_up_to();
            let valid_part = String::from_utf8_lossy(&pending[..valid_up_to]).to_string();
            if err.error_len().is_none() {
                // Keep incomplete trailing multi-byte sequence for the next read.
                pending.drain(..valid_up_to);
                valid_part
            } else {
                // Invalid byte sequence: emit replacement char and advance past it.
                let invalid_len = err.error_len().unwrap_or(1);
                pending.drain(..valid_up_to + invalid_len);
                format!("{}\u{FFFD}", valid_part)
            }
        }
    }
}

fn normalize_fs_path(raw: &str) -> String {
    let trimmed = raw.trim();
    trimmed.strip_prefix(r"\\?\").unwrap_or(trimmed).to_string()
}

fn default_shell_command() -> CommandBuilder {
    #[cfg(target_os = "windows")]
    {
        let mut cmd = CommandBuilder::new("powershell.exe");
        cmd.arg("-NoLogo");
        cmd
    }
    #[cfg(not(target_os = "windows"))]
    {
        let shell = std::env::var("SHELL").unwrap_or_else(|_| "/bin/bash".to_string());
        CommandBuilder::new(shell)
    }
}

pub fn kill_all_ptys(state: &PtyState) {
    if let Ok(mut map) = state.0.lock() {
        for (_, mut session) in map.drain() {
            let _ = session.child.kill();
        }
    }
}

#[tauri::command]
pub fn pty_spawn(
    app: AppHandle,
    state: State<'_, PtyState>,
    session_id: String,
    cwd: Option<String>,
    cols: Option<u16>,
    rows: Option<u16>,
) -> Result<String, String> {
    if session_id.trim().is_empty() {
        return Err("Invalid PTY session_id".to_string());
    }

    // Terminate previous session under the same ID before spawning a replacement.
    {
        let mut guard = state.0.lock().map_err(|e| e.to_string())?;
        if let Some(mut old) = guard.remove(&session_id) {
            let _ = old.child.kill();
        }
    }

    let pty_system = native_pty_system();
    let size = PtySize {
        rows: rows.unwrap_or(24).max(8),
        cols: cols.unwrap_or(96).max(20),
        pixel_width: 0,
        pixel_height: 0,
    };

    let pair = pty_system
        .openpty(size)
        .map_err(|e| format!("Failed to open PTY: {}", e))?;

    let mut cmd = default_shell_command();
    cmd.env("TERM", "xterm-256color");
    cmd.env("COLORTERM", "truecolor");

    let resolved_cwd = cwd
        .as_deref()
        .map(normalize_fs_path)
        .filter(|p| !p.is_empty() && Path::new(p).is_dir());

    if let Some(ref dir) = resolved_cwd {
        cmd.cwd(dir);
    } else if let Ok(home) = std::env::var("USERPROFILE").or_else(|_| std::env::var("HOME")) {
        if Path::new(&home).is_dir() {
            cmd.cwd(home);
        }
    }

    let child = pair
        .slave
        .spawn_command(cmd)
        .map_err(|e| format!("Failed to spawn shell in PTY: {}", e))?;

    let mut reader = pair
        .master
        .try_clone_reader()
        .map_err(|e| format!("Failed to clone PTY reader: {}", e))?;
    let writer = pair
        .master
        .take_writer()
        .map_err(|e| format!("Failed to take PTY writer: {}", e))?;

    {
        let mut guard = state.0.lock().map_err(|e| e.to_string())?;
        guard.insert(
            session_id.clone(),
            PtySession {
                master: pair.master,
                writer,
                child,
            },
        );
    }

    let sid = session_id.clone();
    thread::spawn(move || {
        let mut buf = [0u8; 4096];
        let mut pending = Vec::new();

        loop {
            match reader.read(&mut buf) {
                Ok(0) => break,
                Ok(n) => {
                    let data = decode_utf8_streaming(&mut pending, &buf[..n]);
                    if !data.is_empty() {
                        let _ = app.emit(
                            "pty-output",
                            PtyOutputEvent {
                                session_id: sid.clone(),
                                data,
                            },
                        );
                    }
                }
                Err(_) => break,
            }
        }

        if !pending.is_empty() {
            let tail = String::from_utf8_lossy(&pending).to_string();
            let _ = app.emit(
                "pty-output",
                PtyOutputEvent {
                    session_id: sid.clone(),
                    data: tail,
                },
            );
        }

        let _ = app.emit("pty-exit", PtyExitEvent { session_id: sid });
    });

    Ok(resolved_cwd.unwrap_or_else(|| "default".to_string()))
}

#[tauri::command]
pub fn pty_write(
    state: State<'_, PtyState>,
    session_id: String,
    data: String,
) -> Result<(), String> {
    let mut guard = state.0.lock().map_err(|e| e.to_string())?;
    let session = guard
        .get_mut(&session_id)
        .ok_or_else(|| format!("PTY session '{}' is not active", session_id))?;

    session
        .writer
        .write_all(data.as_bytes())
        .and_then(|_| session.writer.flush())
        .map_err(|e| format!("Failed to write to PTY: {}", e))
}

#[tauri::command]
pub fn pty_resize(
    state: State<'_, PtyState>,
    session_id: String,
    cols: u16,
    rows: u16,
) -> Result<(), String> {
    let guard = state.0.lock().map_err(|e| e.to_string())?;
    if let Some(session) = guard.get(&session_id) {
        session
            .master
            .resize(PtySize {
                rows: rows.max(8),
                cols: cols.max(20),
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|e| format!("Failed to resize PTY: {}", e))?;
    }
    Ok(())
}

#[tauri::command]
pub fn pty_kill(state: State<'_, PtyState>, session_id: String) -> Result<(), String> {
    let mut guard = state.0.lock().map_err(|e| e.to_string())?;
    if let Some(mut session) = guard.remove(&session_id) {
        let _ = session.child.kill();
    }
    Ok(())
}
