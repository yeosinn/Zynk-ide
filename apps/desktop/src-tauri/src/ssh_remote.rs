use crate::cmd_util::silent_command;
use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{self, Receiver};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::State;

static CMD_NONCE: AtomicU64 = AtomicU64::new(1);

#[derive(Deserialize, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SshConnInput {
    pub host: String,
    pub port: u16,
    pub username: String,
    pub auth_method: String,
    pub private_key_path: String,
    pub password: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SshTreeEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub children: Vec<SshTreeEntry>,
}

pub struct SshAskPassGuard {
    path: PathBuf,
}

impl Drop for SshAskPassGuard {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.path);
    }
}

pub struct ActiveSshWorker {
    pub conn_key: String,
    pub child: Child,
    pub stdin: ChildStdin,
    pub rx: Receiver<String>,
    pub _askpass: Option<SshAskPassGuard>,
}

pub struct SshSessionState(pub Mutex<Option<ActiveSshWorker>>);

impl SshSessionState {
    pub fn close_all(&self) {
        if let Ok(mut guard) = self.0.lock() {
            if let Some(mut worker) = guard.take() {
                let _ = worker.child.kill();
                let _ = worker.child.wait();
            }
        }
    }
}

pub fn find_ssh_binary() -> &'static str {
    #[cfg(target_os = "windows")]
    {
        let sys_ssh = r"C:\Windows\System32\OpenSSH\ssh.exe";
        if Path::new(sys_ssh).exists() {
            return sys_ssh;
        }
        "ssh.exe"
    }
    #[cfg(not(target_os = "windows"))]
    {
        "ssh"
    }
}

pub fn attach_ssh_askpass(password: &str) -> Option<(PathBuf, SshAskPassGuard)> {
    let trimmed = password.trim();
    if trimmed.is_empty() {
        return None;
    }
    let nonce = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);

    #[cfg(target_os = "windows")]
    let path = {
        let p = std::env::temp_dir().join(format!("zynk_ssh_askpass_{}.cmd", nonce));
        let script = "@echo off\r\necho %ZYNK_SSH_PASS%\r\n";
        let _ = fs::write(&p, script);
        p
    };

    #[cfg(not(target_os = "windows"))]
    let path = {
        use std::os::unix::fs::PermissionsExt;
        let p = std::env::temp_dir().join(format!("zynk_ssh_askpass_{}.sh", nonce));
        let script = "#!/bin/sh\nprintf '%s\\n' \"$ZYNK_SSH_PASS\"\n";
        let _ = fs::write(&p, script);
        if let Ok(mut perms) = fs::metadata(&p).map(|m| m.permissions()) {
            perms.set_mode(0o700);
            let _ = fs::set_permissions(&p, perms);
        }
        p
    };

    Some((path.clone(), SshAskPassGuard { path }))
}

pub fn validate_conn(conn: &SshConnInput) -> Result<(), String> {
    let host = conn.host.trim();
    let user = conn.username.trim();
    if host.is_empty() || host.starts_with('-') || host.chars().any(char::is_whitespace) {
        return Err("Host SSH inválido".to_string());
    }
    if user.is_empty() || user.starts_with('-') || user.chars().any(char::is_whitespace) {
        return Err("Usuario SSH inválido".to_string());
    }
    if conn.port == 0 {
        return Err("Puerto SSH inválido".to_string());
    }
    Ok(())
}

pub fn posix_quote(raw: &str) -> String {
    format!("'{}'", raw.replace('\'', r"'\''"))
}

fn conn_signature(conn: &SshConnInput) -> String {
    format!(
        "{}@{}:{}:{}:{}",
        conn.username.trim(),
        conn.host.trim(),
        conn.port,
        conn.auth_method,
        conn.private_key_path.trim()
    )
}

fn spawn_persistent_worker(conn: &SshConnInput) -> Result<ActiveSshWorker, String> {
    validate_conn(conn)?;
    let ssh_bin = find_ssh_binary();
    let mut cmd = silent_command(ssh_bin);

    let port_str = conn.port.to_string();
    cmd.args([
        "-T",
        "-o",
        "StrictHostKeyChecking=accept-new",
        "-o",
        "ConnectTimeout=10",
        "-o",
        "ServerAliveInterval=20",
        "-p",
        &port_str,
    ]);

    let key = conn.private_key_path.trim();
    if conn.auth_method == "key" && !key.is_empty() {
        cmd.args(["-i", key, "-o", "BatchMode=yes"]);
    }

    let mut guard = None;
    if !conn.password.trim().is_empty() {
        if let Some((script_path, g)) = attach_ssh_askpass(&conn.password) {
            cmd.env("SSH_ASKPASS", &script_path)
                .env("SSH_ASKPASS_REQUIRE", "force")
                .env("DISPLAY", "zynkide:0")
                .env("ZYNK_SSH_PASS", &conn.password);
            guard = Some(g);
        }
    } else if conn.auth_method != "key" {
        cmd.args(["-o", "BatchMode=yes"]);
    }

    let target = format!("{}@{}", conn.username.trim(), conn.host.trim());
    cmd.arg(target)
        .arg("/bin/sh")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("No se pudo lanzar cliente SSH ({e})"))?;

    let mut stdin = child.stdin.take().ok_or("SSH stdin no disponible")?;
    let stdout = child.stdout.take().ok_or("SSH stdout no disponible")?;
    let stderr = child.stderr.take();

    let (tx, rx) = mpsc::channel::<String>();
    thread::spawn(move || {
        let reader = BufReader::new(stdout);
        for line in reader.lines().map_while(Result::ok) {
            if tx.send(line).is_err() {
                break;
            }
        }
    });

    let err_buf = std::sync::Arc::new(Mutex::new(String::new()));
    if let Some(err_pipe) = stderr {
        let err_clone = std::sync::Arc::clone(&err_buf);
        thread::spawn(move || {
            let reader = BufReader::new(err_pipe);
            for line in reader.lines().map_while(Result::ok) {
                if let Ok(mut b) = err_clone.lock() {
                    if b.len() < 4000 {
                        b.push_str(&line);
                        b.push('\n');
                    }
                }
            }
        });
    }

    // Verify shell handshake immediately with a sentinel token
    let ready_token = format!("ZYNK_READY_{}", CMD_NONCE.fetch_add(1, Ordering::Relaxed));
    writeln!(stdin, "printf '%s\\n' '{ready_token}'")
        .and_then(|_| stdin.flush())
        .map_err(|e| format!("Error iniciando sesión SSH: {e}"))?;

    let deadline = std::time::Instant::now() + Duration::from_secs(14);
    let mut connected = false;
    while std::time::Instant::now() < deadline {
        match rx.recv_timeout(Duration::from_millis(250)) {
            Ok(line) => {
                if line.trim() == ready_token {
                    connected = true;
                    break;
                }
            }
            Err(mpsc::RecvTimeoutError::Timeout) => {
                if let Ok(Some(_)) = child.try_wait() {
                    break;
                }
            }
            Err(mpsc::RecvTimeoutError::Disconnected) => break,
        }
    }

    if !connected {
        let _ = child.kill();
        let _ = child.wait();
        let err_msg = err_buf
            .lock()
            .map(|g| g.trim().to_string())
            .unwrap_or_default();
        return Err(if err_msg.is_empty() {
            "Tiempo agotado o autenticación SSH rechazada".to_string()
        } else {
            err_msg
        });
    }

    Ok(ActiveSshWorker {
        conn_key: conn_signature(conn),
        child,
        stdin,
        rx,
        _askpass: guard,
    })
}

fn run_persistent_shell(
    state: &State<'_, SshSessionState>,
    conn: &SshConnInput,
    remote_script: &str,
) -> Result<String, String> {
    let sig = conn_signature(conn);
    let mut guard = state.0.lock().map_err(|_| "Lock SSH corrupto".to_string())?;

    let needs_spawn = match guard.as_mut() {
        Some(w) if w.conn_key == sig => !matches!(w.child.try_wait(), Ok(None)),
        _ => true,
    };

    if needs_spawn {
        if let Some(mut old) = guard.take() {
            let _ = old.child.kill();
            let _ = old.child.wait();
        }
        *guard = Some(spawn_persistent_worker(conn)?);
    }

    let worker = guard.as_mut().ok_or("Sesión SSH no inicializada")?;
    let nonce = CMD_NONCE.fetch_add(1, Ordering::Relaxed);
    let begin_marker = format!("__ZYNK_BEGIN_{nonce}__");
    let end_prefix = format!("__ZYNK_END_{nonce}__:");

    let framed = format!(
        "printf '%s\\n' '{begin_marker}'\n{remote_script}\n__zynk_rc=$?\nprintf '\\n%s%d__\\n' '{end_prefix}' \"$__zynk_rc\"\n"
    );

    if writeln!(worker.stdin, "{framed}")
        .and_then(|_| worker.stdin.flush())
        .is_err()
    {
        // Reconnect once automatically if pipe dropped
        let _ = worker.child.kill();
        let _ = worker.child.wait();
        *guard = Some(spawn_persistent_worker(conn)?);
        let retry_worker = guard.as_mut().ok_or("Reconexión SSH fallida")?;
        writeln!(retry_worker.stdin, "{framed}")
            .and_then(|_| retry_worker.stdin.flush())
            .map_err(|e| format!("Error enviando orden SSH: {e}"))?;
    }

    let worker = guard.as_mut().unwrap();
    let deadline = std::time::Instant::now() + Duration::from_secs(20);
    let mut in_body = false;
    let mut lines: Vec<String> = Vec::new();

    while std::time::Instant::now() < deadline {
        match worker.rx.recv_timeout(Duration::from_millis(250)) {
            Ok(line) => {
                if !in_body {
                    if line.trim() == begin_marker {
                        in_body = true;
                    }
                    continue;
                }
                if let Some(rest) = line.strip_prefix(&end_prefix) {
                    let code_str = rest.trim_end_matches('_').trim();
                    let exit_code = code_str.parse::<i32>().unwrap_or(0);
                    if exit_code != 0 {
                        let out_text = lines.join("\n").trim().to_string();
                        return Err(if out_text.is_empty() {
                            format!("Comando SSH devolvió código {exit_code}")
                        } else {
                            out_text
                        });
                    }
                    return Ok(lines.join("\n"));
                }
                lines.push(line);
            }
            Err(mpsc::RecvTimeoutError::Timeout) => {
                if let Ok(Some(_)) = worker.child.try_wait() {
                    break;
                }
            }
            Err(mpsc::RecvTimeoutError::Disconnected) => break,
        }
    }

    // Drop broken session cleanly
    if let Some(mut dead) = guard.take() {
        let _ = dead.child.kill();
        let _ = dead.child.wait();
    }
    Err("La conexión SSH se cerró o tardó demasiado en responder".to_string())
}

#[tauri::command]
pub fn ssh_disconnect_session(state: State<'_, SshSessionState>) {
    state.close_all();
}

#[tauri::command]
pub fn ssh_test_connection(
    state: State<'_, SshSessionState>,
    conn: SshConnInput,
    remote_folder: String,
) -> Result<String, String> {
    let clean_dir = if remote_folder.trim().is_empty() {
        "~"
    } else {
        remote_folder.trim()
    };
    let script = if clean_dir == "~" {
        "cd ~ && pwd".to_string()
    } else {
        format!("cd {} 2>&1 && pwd", posix_quote(clean_dir))
    };
    let resolved = run_persistent_shell(&state, &conn, &script)?;
    Ok(resolved.lines().last().unwrap_or(clean_dir).trim().to_string())
}

#[tauri::command]
pub fn ssh_list_dir(
    state: State<'_, SshSessionState>,
    conn: SshConnInput,
    remote_dir: String,
) -> Result<Vec<SshTreeEntry>, String> {
    let dir_clean = if remote_dir.trim().is_empty() {
        ".".to_string()
    } else {
        remote_dir.trim().trim_end_matches('/').to_string()
    };
    let base_dir = if dir_clean.is_empty() {
        "/".to_string()
    } else {
        dir_clean
    };

    let quoted = posix_quote(&base_dir);
    let script = format!("cd {quoted} 2>&1 && ls -1Ap -- .");
    let raw = run_persistent_shell(&state, &conn, &script)?;

    let mut dirs = Vec::new();
    let mut files = Vec::new();

    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed == "./" || trimmed == "../" {
            continue;
        }
        let is_dir = trimmed.ends_with('/');
        let name = trimmed.trim_end_matches('/').to_string();
        if name == ".git" || name == "node_modules" || name == "target" {
            continue;
        }
        let full_path = if base_dir == "/" {
            format!("/{name}")
        } else {
            format!("{base_dir}/{name}")
        };

        let entry = SshTreeEntry {
            name,
            path: full_path,
            is_dir,
            children: Vec::new(),
        };
        if is_dir {
            dirs.push(entry);
        } else {
            files.push(entry);
        }
    }

    dirs.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    files.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    dirs.extend(files);
    Ok(dirs)
}

#[tauri::command]
pub fn ssh_read_file(
    state: State<'_, SshSessionState>,
    conn: SshConnInput,
    remote_file: String,
) -> Result<String, String> {
    let q = posix_quote(remote_file.trim());
    let script = format!("base64 -w0 -- {q} 2>/dev/null || base64 -- {q} 2>&1");
    let raw_b64 = run_persistent_shell(&state, &conn, &script)?;
    let compact: String = raw_b64.chars().filter(|c| !c.is_whitespace()).collect();
    if compact.is_empty() {
        return Ok(String::new());
    }
    let bytes = BASE64
        .decode(compact.as_bytes())
        .map_err(|_| "Error decodificando archivo remoto desde Base64".to_string())?;
    if bytes.len() > 2 * 1024 * 1024 {
        return Err("El archivo remoto supera el límite de 2 MB en el editor".to_string());
    }
    String::from_utf8(bytes).map_err(|_| "El archivo remoto es binario o no UTF-8".to_string())
}

#[tauri::command]
pub fn ssh_write_file(
    state: State<'_, SshSessionState>,
    conn: SshConnInput,
    remote_file: String,
    content: String,
) -> Result<(), String> {
    let q = posix_quote(remote_file.trim());
    let encoded = BASE64.encode(content.as_bytes());
    let mut chunks = String::from("{ ");
    for part in encoded.as_bytes().chunks(24_000) {
        let s = std::str::from_utf8(part).unwrap_or("");
        chunks.push_str(&format!("printf '%s' '{s}'; "));
    }
    chunks.push('}');
    let script = format!(
        "mkdir -p \"$(dirname {q})\" && ({chunks} | (base64 -d > {q} 2>/dev/null || base64 -D > {q}))"
    );
    run_persistent_shell(&state, &conn, &script)?;
    Ok(())
}

#[tauri::command]
pub fn ssh_create_entry(
    state: State<'_, SshSessionState>,
    conn: SshConnInput,
    remote_path: String,
    is_dir: bool,
) -> Result<(), String> {
    let q = posix_quote(remote_path.trim());
    let script = if is_dir {
        format!("mkdir -p -- {q} 2>&1")
    } else {
        format!("mkdir -p \"$(dirname {q})\" && touch -- {q} 2>&1")
    };
    run_persistent_shell(&state, &conn, &script)?;
    Ok(())
}

#[tauri::command]
pub fn ssh_rename_entry(
    state: State<'_, SshSessionState>,
    conn: SshConnInput,
    old_path: String,
    new_path: String,
) -> Result<(), String> {
    let q_old = posix_quote(old_path.trim());
    let q_new = posix_quote(new_path.trim());
    let script = format!("mv -- {q_old} {q_new} 2>&1");
    run_persistent_shell(&state, &conn, &script)?;
    Ok(())
}

#[tauri::command]
pub fn ssh_delete_entry(
    state: State<'_, SshSessionState>,
    conn: SshConnInput,
    target_path: String,
    is_dir: bool,
) -> Result<(), String> {
    let trimmed = target_path.trim();
    if trimmed.is_empty() || trimmed == "/" {
        return Err("No puedes eliminar la raíz remota".to_string());
    }
    let q = posix_quote(trimmed);
    let script = if is_dir {
        format!("rm -rf -- {q} 2>&1")
    } else {
        format!("rm -f -- {q} 2>&1")
    };
    run_persistent_shell(&state, &conn, &script)?;
    Ok(())
}
