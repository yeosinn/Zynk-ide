use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{SystemTime, UNIX_EPOCH};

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

fn build_ssh_command(
    conn: &SshConnInput,
    remote_script: &str,
) -> Result<(Command, Option<SshAskPassGuard>), String> {
    validate_conn(conn)?;
    let ssh_bin = find_ssh_binary();
    let mut cmd = Command::new(ssh_bin);

    let port_str = conn.port.to_string();
    cmd.args([
        "-o",
        "StrictHostKeyChecking=accept-new",
        "-o",
        "ConnectTimeout=10",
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
    cmd.arg(target).arg(remote_script);

    Ok((cmd, guard))
}

fn run_ssh_text(conn: &SshConnInput, remote_script: &str) -> Result<String, String> {
    let (mut cmd, _guard) = build_ssh_command(conn, remote_script)?;
    let out = cmd
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .map_err(|e| format!("No se pudo lanzar cliente SSH ({e}). Asegúrate de tener OpenSSH instalado."))?;

    if !out.status.success() {
        let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
        return Err(if stderr.is_empty() {
            "Conexión o comando SSH falló".to_string()
        } else {
            stderr
        });
    }

    Ok(String::from_utf8_lossy(&out.stdout).to_string())
}

#[tauri::command]
pub fn ssh_test_connection(conn: SshConnInput, remote_folder: String) -> Result<String, String> {
    let clean_dir = if remote_folder.trim().is_empty() {
        "~"
    } else {
        remote_folder.trim()
    };
    let script = if clean_dir == "~" {
        "cd ~ && pwd".to_string()
    } else {
        format!("cd {} && pwd", posix_quote(clean_dir))
    };
    let resolved = run_ssh_text(&conn, &script)?;
    Ok(resolved.trim().to_string())
}

#[tauri::command]
pub fn ssh_list_dir(conn: SshConnInput, remote_dir: String) -> Result<Vec<SshTreeEntry>, String> {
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
    let script = format!("cd {quoted} && ls -1Ap -- .");
    let raw = run_ssh_text(&conn, &script)?;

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
pub fn ssh_read_file(conn: SshConnInput, remote_file: String) -> Result<String, String> {
    let q = posix_quote(remote_file.trim());
    let script = format!("base64 -w0 -- {q} 2>/dev/null || base64 -- {q}");
    let raw_b64 = run_ssh_text(&conn, &script)?;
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
pub fn ssh_write_file(conn: SshConnInput, remote_file: String, content: String) -> Result<(), String> {
    let q = posix_quote(remote_file.trim());
    let encoded = BASE64.encode(content.as_bytes());
    let script = format!(
        "mkdir -p \"$(dirname {q})\" && (base64 -d > {q} 2>/dev/null || base64 -D > {q})"
    );
    let (mut cmd, _guard) = build_ssh_command(&conn, &script)?;
    let mut child = cmd
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("No se pudo iniciar SSH para guardar: {e}"))?;

    if let Some(mut stdin) = child.stdin.take() {
        stdin
            .write_all(encoded.as_bytes())
            .map_err(|e| format!("Error enviando contenido al servidor: {e}"))?;
    }

    let out = child
        .wait_with_output()
        .map_err(|e| format!("Error esperando respuesta SSH: {e}"))?;

    if !out.status.success() {
        let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
        return Err(if stderr.is_empty() {
            "No se pudo guardar el archivo remoto".to_string()
        } else {
            stderr
        });
    }

    Ok(())
}

#[tauri::command]
pub fn ssh_create_entry(
    conn: SshConnInput,
    remote_path: String,
    is_dir: bool,
) -> Result<(), String> {
    let q = posix_quote(remote_path.trim());
    let script = if is_dir {
        format!("mkdir -p -- {q}")
    } else {
        format!("mkdir -p \"$(dirname {q})\" && touch -- {q}")
    };
    run_ssh_text(&conn, &script)?;
    Ok(())
}

#[tauri::command]
pub fn ssh_rename_entry(
    conn: SshConnInput,
    old_path: String,
    new_path: String,
) -> Result<(), String> {
    let q_old = posix_quote(old_path.trim());
    let q_new = posix_quote(new_path.trim());
    let script = format!("mv -- {q_old} {q_new}");
    run_ssh_text(&conn, &script)?;
    Ok(())
}

#[tauri::command]
pub fn ssh_delete_entry(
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
        format!("rm -rf -- {q}")
    } else {
        format!("rm -f -- {q}")
    };
    run_ssh_text(&conn, &script)?;
    Ok(())
}
