use crate::cmd_util::silent_command;
use serde::Serialize;
use std::fs;
use std::io::{BufRead, BufReader, Read};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

use crate::workspace::{clean_unc_string, resolve_within_root};

const MAX_OUTPUT_BYTES: usize = 64 * 1024;
const EXEC_TIMEOUT: Duration = Duration::from_secs(5);
const CMD_TIMEOUT: Duration = Duration::from_secs(20);

pub struct ProcessState(pub Mutex<Option<Child>>);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExecutionResponse {
    pub ok: bool,
    pub stdout: String,
    pub stderr: String,
    pub exit_code: Option<i32>,
    pub timed_out: bool,
    pub duration_ms: u128,
    pub runtime_used: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct ProcessLogEvent {
    level: String,
    line: String,
}

pub fn detect_js_runtime() -> Option<String> {
    for candidate in ["bun", "node"] {
        if let Ok(output) = silent_command(candidate).arg("--version").output() {
            if output.status.success() {
                return Some(candidate.to_string());
            }
        }
    }
    None
}

fn read_capped<R: Read>(mut reader: R) -> String {
    let mut buf = vec![0u8; MAX_OUTPUT_BYTES + 1];
    let mut total = 0;
    while total < buf.len() {
        match reader.read(&mut buf[total..]) {
            Ok(0) => break,
            Ok(n) => total += n,
            Err(_) => break,
        }
    }
    let truncated = total > MAX_OUTPUT_BYTES;
    let slice = &buf[..total.min(MAX_OUTPUT_BYTES)];
    let mut text = String::from_utf8_lossy(slice).to_string();
    if truncated {
        text.push_str("\n[Salida truncada a 64 KB por seguridad]");
    }
    text
}

fn wait_with_timeout(mut cmd: Command, timeout: Duration, label: &str) -> Result<ExecutionResponse, String> {
    let started = Instant::now();
    cmd.stdout(Stdio::piped()).stderr(Stdio::piped());

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("No se pudo iniciar {label}: {e}"))?;

    let stdout_handle = child.stdout.take().map(|r| std::thread::spawn(move || read_capped(r)));
    let stderr_handle = child.stderr.take().map(|r| std::thread::spawn(move || read_capped(r)));

    let mut timed_out = false;
    let status = loop {
        match child.try_wait() {
            Ok(Some(s)) => break Some(s),
            Ok(None) => {
                if started.elapsed() >= timeout {
                    let _ = child.kill();
                    let _ = child.wait();
                    timed_out = true;
                    break None;
                }
                std::thread::sleep(Duration::from_millis(25));
            }
            Err(_) => break None,
        }
    };

    let stdout = stdout_handle.and_then(|h| h.join().ok()).unwrap_or_default();
    let mut stderr = stderr_handle.and_then(|h| h.join().ok()).unwrap_or_default();
    if timed_out {
        stderr.push_str(&format!("\nTiempo límite excedido ({}s).", timeout.as_secs()));
    }

    let exit_code = status.and_then(|s| s.code());
    Ok(ExecutionResponse {
        ok: !timed_out && exit_code == Some(0),
        stdout,
        stderr,
        exit_code,
        timed_out,
        duration_ms: started.elapsed().as_millis(),
        runtime_used: label.to_string(),
    })
}

fn execute_js_file(runtime: &str, entry_file: &Path, work_dir: &Path) -> Result<ExecutionResponse, String> {
    let mut cmd = silent_command(runtime);
    if runtime == "bun" {
        cmd.arg("run").arg(entry_file);
    } else {
        cmd.arg(entry_file);
    }
    cmd.current_dir(work_dir);
    wait_with_timeout(cmd, EXEC_TIMEOUT, runtime)
}

fn sanitize_id(raw: &str) -> String {
    let clean: String = raw
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect();
    if clean.is_empty() {
        "scratch".to_string()
    } else {
        clean
    }
}

#[tauri::command]
pub fn run_js_sandbox(mission_id: String, code: String) -> Result<ExecutionResponse, String> {
    let runtime = detect_js_runtime()
        .ok_or_else(|| "No se detectó Bun ni Node.js instalado en el sistema.".to_string())?;
    let sandbox_dir = std::env::temp_dir()
        .join("zynkide-sandboxes")
        .join(sanitize_id(&mission_id));
    fs::create_dir_all(&sandbox_dir).map_err(|e| format!("Error creando sandbox: {e}"))?;

    let entry_file = sandbox_dir.join("solution.mjs");
    fs::write(&entry_file, code.as_bytes()).map_err(|e| format!("Error escribiendo archivo: {e}"))?;
    execute_js_file(&runtime, &entry_file, &sandbox_dir)
}

#[tauri::command]
pub fn run_mission_tests(
    mission_id: String,
    solution_filename: String,
    code: String,
    harness_code: String,
) -> Result<ExecutionResponse, String> {
    let runtime = detect_js_runtime()
        .ok_or_else(|| "No se detectó Bun ni Node.js instalado en el sistema.".to_string())?;
    let sandbox_dir = std::env::temp_dir()
        .join("zynkide-sandboxes")
        .join(sanitize_id(&mission_id));
    fs::create_dir_all(&sandbox_dir).map_err(|e| format!("Error creando sandbox: {e}"))?;

    let safe_name: String = solution_filename
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '.' || *c == '_' || *c == '-')
        .collect();
    let sol_name = if safe_name.is_empty() {
        "solution.mjs".to_string()
    } else {
        safe_name
    };

    fs::write(sandbox_dir.join(&sol_name), code.as_bytes())
        .map_err(|e| format!("Error escribiendo solución: {e}"))?;
    let harness_file = sandbox_dir.join("__zynk_harness.mjs");
    fs::write(&harness_file, harness_code.as_bytes())
        .map_err(|e| format!("Error escribiendo harness: {e}"))?;

    execute_js_file(&runtime, &harness_file, &sandbox_dir)
}

#[tauri::command]
pub fn run_workspace_file(root_path: String, file_path: String) -> Result<ExecutionResponse, String> {
    let runtime = detect_js_runtime()
        .ok_or_else(|| "No se detectó Bun ni Node.js instalado en el sistema.".to_string())?;
    let root_raw = fs::canonicalize(&root_path).map_err(|e| format!("Workspace inválido: {e}"))?;
    let resolved_raw = resolve_within_root(&root_path, &file_path)?;
    let root = PathBuf::from(clean_unc_string(&root_raw));
    let resolved = PathBuf::from(clean_unc_string(&resolved_raw));
    execute_js_file(&runtime, &resolved, &root)
}

#[tauri::command]
pub fn run_terminal_command(root_path: String, command_line: String) -> Result<ExecutionResponse, String> {
    let trimmed = command_line.trim();
    if trimmed.is_empty() {
        return Err("Comando vacío".to_string());
    }
    let root_raw = fs::canonicalize(&root_path).map_err(|e| format!("Workspace inválido: {e}"))?;
    let root = PathBuf::from(clean_unc_string(&root_raw));

    #[cfg(target_os = "windows")]
    let mut cmd = {
        let mut c = silent_command("cmd");
        c.args(["/C", trimmed]);
        c
    };

    #[cfg(not(target_os = "windows"))]
    let mut cmd = {
        let mut c = silent_command("sh");
        c.args(["-c", trimmed]);
        c
    };

    cmd.current_dir(root);
    wait_with_timeout(cmd, CMD_TIMEOUT, "terminal")
}

#[tauri::command]
pub fn start_long_process(
    app: AppHandle,
    proc_state: tauri::State<ProcessState>,
    root_path: String,
    file_path: String,
) -> Result<String, String> {
    let runtime = detect_js_runtime()
        .ok_or_else(|| "No se detectó Bun ni Node.js instalado.".to_string())?;
    let root_raw = fs::canonicalize(&root_path).map_err(|e| format!("Workspace inválido: {e}"))?;
    let resolved_raw = resolve_within_root(&root_path, &file_path)?;
    let root = PathBuf::from(clean_unc_string(&root_raw));
    let resolved = PathBuf::from(clean_unc_string(&resolved_raw));

    {
        let mut guard = proc_state.0.lock().map_err(|_| "Lock proceso corrupto".to_string())?;
        if let Some(mut existing) = guard.take() {
            let _ = existing.kill();
            let _ = existing.wait();
        }
    }

    let mut cmd = silent_command(&runtime);
    if runtime == "bun" {
        cmd.arg("run").arg(&resolved);
    } else {
        cmd.arg(&resolved);
    }
    cmd.current_dir(&root)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("No se pudo arrancar proceso: {e}"))?;

    if let Some(stdout) = child.stdout.take() {
        let app_clone = app.clone();
        std::thread::spawn(move || {
            let reader = BufReader::new(stdout);
            for line in reader.lines().map_while(Result::ok) {
                let _ = app_clone.emit(
                    "process-log",
                    ProcessLogEvent {
                        level: "stdout".to_string(),
                        line,
                    },
                );
            }
        });
    }

    if let Some(stderr) = child.stderr.take() {
        let app_clone = app.clone();
        std::thread::spawn(move || {
            let reader = BufReader::new(stderr);
            for line in reader.lines().map_while(Result::ok) {
                let _ = app_clone.emit(
                    "process-log",
                    ProcessLogEvent {
                        level: "stderr".to_string(),
                        line,
                    },
                );
            }
        });
    }

    let mut guard = proc_state.0.lock().map_err(|_| "Lock proceso corrupto".to_string())?;
    *guard = Some(child);
    Ok(runtime)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolchainProbe {
    pub id: String,
    pub name: String,
    pub command: String,
    pub available: bool,
}

#[tauri::command]
pub fn detect_toolchains() -> Vec<ToolchainProbe> {
    let probes: [(&str, &str, &str, &str); 11] = [
        ("node", "Node.js", "node", "--version"),
        ("bun", "Bun", "bun", "--version"),
        ("cargo", "Rust / Cargo", "cargo", "--version"),
        ("python", "Python", "python", "--version"),
        ("cmake", "CMake", "cmake", "--version"),
        ("ninja", "Ninja Build", "ninja", "--version"),
        ("gpp", "G++ / MinGW", "g++", "--version"),
        ("clangpp", "Clang++", "clang++", "--version"),
        ("java", "Java JDK", "java", "-version"),
        ("gradle", "Gradle", "gradle", "--version"),
        ("adb", "Android ADB", "adb", "version"),
    ];
    probes
        .iter()
        .map(|(id, name, cmd, arg)| {
            let available = silent_command(cmd)
                .arg(arg)
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status()
                .map(|s| s.success())
                .unwrap_or(false);
            ToolchainProbe {
                id: id.to_string(),
                name: name.to_string(),
                command: cmd.to_string(),
                available,
            }
        })
        .collect()
}

#[tauri::command]
pub fn stop_long_process(proc_state: tauri::State<ProcessState>) -> Result<(), String> {
    let mut guard = proc_state.0.lock().map_err(|_| "Lock proceso corrupto".to_string())?;
    if let Some(mut child) = guard.take() {
        let _ = child.kill();
        let _ = child.wait();
    }
    Ok(())
}
