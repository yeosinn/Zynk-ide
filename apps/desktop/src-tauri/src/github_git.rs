use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GitBranchList {
    pub current: String,
    pub branches: Vec<String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GitProgressEvent {
    pub message: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GitIdentity {
    pub name: String,
    pub email: String,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GithubUserProfile {
    pub login: String,
    pub name: Option<String>,
    pub avatar_url: String,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GithubRepoSummary {
    pub full_name: String,
    pub clone_url: String,
    pub private: bool,
    pub default_branch: String,
    pub updated_at: String,
}

struct AskPassGuard {
    path: PathBuf,
}

impl Drop for AskPassGuard {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.path);
    }
}

fn attach_git_auth(cmd: &mut Command, pat_token: Option<&str>) -> Option<AskPassGuard> {
    let token = pat_token.map(|s| s.trim()).filter(|s| !s.is_empty())?;
    let nonce = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);

    #[cfg(target_os = "windows")]
    let path = {
        let p = std::env::temp_dir().join(format!("zynk_askpass_{}.cmd", nonce));
        let script = "@echo off\r\nif \"%~1\"==\"Username\" (echo x-access-token) else (echo %ZYNK_GIT_PAT%)\r\n";
        let _ = fs::write(&p, script);
        p
    };

    #[cfg(not(target_os = "windows"))]
    let path = {
        use std::os::unix::fs::PermissionsExt;
        let p = std::env::temp_dir().join(format!("zynk_askpass_{}.sh", nonce));
        let script = "#!/bin/sh\ncase \"$1\" in\n  *Username*) echo x-access-token ;;\n  *) printf '%s\\n' \"$ZYNK_GIT_PAT\" ;;\nesac\n";
        let _ = fs::write(&p, script);
        if let Ok(mut perms) = fs::metadata(&p).map(|m| m.permissions()) {
            perms.set_mode(0o700);
            let _ = fs::set_permissions(&p, perms);
        }
        p
    };

    cmd.env("GIT_TERMINAL_PROMPT", "0")
        .env("GCM_INTERACTIVE", "never")
        .env("GIT_ASKPASS", &path)
        .env("ZYNK_GIT_PAT", token);

    Some(AskPassGuard { path })
}

fn clean_unc_str(p: &Path) -> String {
    let s = p.to_string_lossy().to_string();
    s.strip_prefix(r"\\?\").unwrap_or(&s).to_string()
}

fn normalize_git_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.starts_with('-') || trimmed.chars().any(char::is_whitespace) {
        return Err("URL o slug owner/repo de GitHub inválido".to_string());
    }
    if trimmed.contains("://") || trimmed.starts_with("git@") {
        return Ok(trimmed.to_string());
    }
    let parts: Vec<&str> = trimmed.split('/').filter(|s| !s.is_empty()).collect();
    if parts.len() == 2 {
        return Ok(format!("https://github.com/{}/{}.git", parts[0], parts[1]));
    }
    Err("Introduce una URL Git válida o formato usuario/repo".to_string())
}

fn infer_repo_folder_name(url: &str) -> String {
    let last = url.trim_end_matches('/').rsplit('/').next().unwrap_or("repo");
    let clean = last.strip_suffix(".git").unwrap_or(last);
    let sanitized: String = clean
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.' {
                c
            } else {
                '-'
            }
        })
        .collect();
    if sanitized.is_empty() {
        "cloned-repo".to_string()
    } else {
        sanitized
    }
}

#[tauri::command]
pub fn git_get_identity() -> GitIdentity {
    let read_cfg = |key: &str| -> String {
        Command::new("git")
            .args(["config", "--global", "--get", key])
            .output()
            .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
            .unwrap_or_default()
    };
    GitIdentity {
        name: read_cfg("user.name"),
        email: read_cfg("user.email"),
    }
}

#[tauri::command]
pub fn git_set_identity(name: String, email: String) -> Result<(), String> {
    let clean_name = name.trim();
    let clean_email = email.trim();
    if clean_name.is_empty() || clean_email.is_empty() {
        return Err("Nombre y email Git obligatorios".to_string());
    }
    let s1 = Command::new("git")
        .args(["config", "--global", "user.name", clean_name])
        .status()
        .map_err(|e| e.to_string())?;
    let s2 = Command::new("git")
        .args(["config", "--global", "user.email", clean_email])
        .status()
        .map_err(|e| e.to_string())?;
    if !s1.success() || !s2.success() {
        return Err("No se pudo guardar git config --global".to_string());
    }
    Ok(())
}

#[tauri::command]
pub fn github_verify_pat(pat_token: String) -> Result<GithubUserProfile, String> {
    let clean = pat_token.trim();
    if clean.is_empty() {
        return Err("Introduce un Personal Access Token de GitHub".to_string());
    }
    let out = Command::new("curl")
        .args([
            "-sS",
            "--fail-with-body",
            "-H",
            "Accept: application/vnd.github+json",
            "-H",
            "User-Agent: ZynkIDE",
            "-H",
            &format!("Authorization: Bearer {}", clean),
            "https://api.github.com/user",
        ])
        .output()
        .map_err(|e| format!("Error llamando a GitHub API: {}", e))?;

    if !out.status.success() {
        return Err("Token de GitHub inválido o sin permisos".to_string());
    }

    #[derive(Deserialize)]
    struct RawUser {
        login: String,
        name: Option<String>,
        avatar_url: String,
    }
    let raw: RawUser = serde_json::from_slice(&out.stdout)
        .map_err(|_| "Respuesta inesperada de GitHub API".to_string())?;
    Ok(GithubUserProfile {
        login: raw.login,
        name: raw.name,
        avatar_url: raw.avatar_url,
    })
}

#[tauri::command]
pub fn github_list_user_repos(pat_token: String) -> Result<Vec<GithubRepoSummary>, String> {
    let clean = pat_token.trim();
    if clean.is_empty() {
        return Ok(Vec::new());
    }
    let out = Command::new("curl")
        .args([
            "-sS",
            "-H",
            "Accept: application/vnd.github+json",
            "-H",
            "User-Agent: ZynkIDE",
            "-H",
            &format!("Authorization: Bearer {}", clean),
            "https://api.github.com/user/repos?sort=updated&per_page=25",
        ])
        .output()
        .map_err(|e| format!("Error listando repos: {}", e))?;

    if !out.status.success() {
        return Err("No se pudieron cargar tus repositorios".to_string());
    }

    #[derive(Deserialize)]
    struct RawRepo {
        full_name: String,
        clone_url: String,
        private: bool,
        default_branch: Option<String>,
        updated_at: Option<String>,
    }

    let items: Vec<RawRepo> = serde_json::from_slice(&out.stdout).unwrap_or_default();
    Ok(items
        .into_iter()
        .map(|r| GithubRepoSummary {
            full_name: r.full_name,
            clone_url: r.clone_url,
            private: r.private,
            default_branch: r.default_branch.unwrap_or_else(|| "main".to_string()),
            updated_at: r.updated_at.unwrap_or_default(),
        })
        .collect())
}

#[tauri::command]
pub fn git_clone_repo(
    app: AppHandle,
    url_or_slug: String,
    dest_parent: String,
    branch: Option<String>,
    shallow: Option<bool>,
    pat_token: Option<String>,
) -> Result<String, String> {
    let url = normalize_git_url(&url_or_slug)?;
    let clean_dest = dest_parent.trim().strip_prefix(r"\\?\").unwrap_or(dest_parent.trim());
    let parent = Path::new(clean_dest);
    if !parent.is_dir() {
        return Err("La carpeta destino no existe".to_string());
    }

    let folder_name = infer_repo_folder_name(&url);
    let target_dir = parent.join(&folder_name);
    if target_dir.exists() {
        return Err(format!("Ya existe la carpeta '{}' en esa ubicación", folder_name));
    }

    let _ = app.emit(
        "git-progress",
        GitProgressEvent {
            message: format!("Clonando {}...", url),
        },
    );

    let mut cmd = Command::new("git");
    let _guard = attach_git_auth(&mut cmd, pat_token.as_deref());
    cmd.arg("clone");
    if shallow.unwrap_or(true) {
        cmd.args(["--depth", "1"]);
    }
    if let Some(ref b) = branch {
        let bt = b.trim();
        if !bt.is_empty() && !bt.starts_with('-') {
            cmd.args(["--branch", bt]);
        }
    }
    cmd.arg(&url)
        .arg(&target_dir)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let out = cmd
        .output()
        .map_err(|e| format!("No se pudo ejecutar git clone: {}", e))?;

    if !out.status.success() {
        let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
        return Err(if stderr.is_empty() {
            "git clone falló".to_string()
        } else {
            stderr
        });
    }

    Ok(clean_unc_str(&target_dir))
}

#[tauri::command]
pub fn git_pull_repo(root_path: String, pat_token: Option<String>) -> Result<String, String> {
    let mut cmd = Command::new("git");
    let _guard = attach_git_auth(&mut cmd, pat_token.as_deref());
    let out = cmd
        .args(["-C", &root_path, "pull"])
        .output()
        .map_err(|e| format!("git pull error: {}", e))?;
    let msg = format!(
        "{}\n{}",
        String::from_utf8_lossy(&out.stdout),
        String::from_utf8_lossy(&out.stderr)
    )
    .trim()
    .to_string();
    if !out.status.success() {
        return Err(msg);
    }
    Ok(if msg.is_empty() { "Actualizado (Already up to date)".to_string() } else { msg })
}

#[tauri::command]
pub fn git_push_repo(root_path: String, pat_token: Option<String>) -> Result<String, String> {
    let mut cmd = Command::new("git");
    let _guard = attach_git_auth(&mut cmd, pat_token.as_deref());
    let out = cmd
        .args(["-C", &root_path, "push"])
        .output()
        .map_err(|e| format!("git push error: {}", e))?;
    let msg = format!(
        "{}\n{}",
        String::from_utf8_lossy(&out.stdout),
        String::from_utf8_lossy(&out.stderr)
    )
    .trim()
    .to_string();
    if !out.status.success() {
        return Err(msg);
    }
    Ok(if msg.is_empty() { "Push completado".to_string() } else { msg })
}

#[tauri::command]
pub fn git_list_branches(root_path: String) -> Result<GitBranchList, String> {
    let curr_out = Command::new("git")
        .args(["-C", &root_path, "rev-parse", "--abbrev-ref", "HEAD"])
        .output()
        .map_err(|e| e.to_string())?;
    let current = String::from_utf8_lossy(&curr_out.stdout).trim().to_string();

    let all_out = Command::new("git")
        .args(["-C", &root_path, "branch", "--format=%(refname:short)"])
        .output()
        .map_err(|e| e.to_string())?;
    let branches: Vec<String> = String::from_utf8_lossy(&all_out.stdout)
        .lines()
        .map(|l| l.trim().to_string())
        .filter(|l| !l.is_empty())
        .collect();

    Ok(GitBranchList { current, branches })
}

#[tauri::command]
pub fn git_checkout_branch(
    root_path: String,
    branch_name: String,
    create_new: bool,
) -> Result<String, String> {
    let clean = branch_name.trim();
    if clean.is_empty() || clean.starts_with('-') || clean.chars().any(char::is_whitespace) {
        return Err("Nombre de rama inválido".to_string());
    }
    let mut args = vec!["-C", &root_path, "checkout"];
    if create_new {
        args.push("-b");
    }
    args.push(clean);

    let out = Command::new("git")
        .args(&args)
        .output()
        .map_err(|e| e.to_string())?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }
    Ok(clean.to_string())
}

#[tauri::command]
pub fn git_stage_file(root_path: String, rel_path: String, stage: bool) -> Result<(), String> {
    let clean = rel_path.trim();
    if clean.is_empty() || clean.starts_with('-') {
        return Err("Ruta de archivo inválida".to_string());
    }
    let out = if stage {
        Command::new("git")
            .args(["-C", &root_path, "add", "--", clean])
            .output()
    } else {
        Command::new("git")
            .args(["-C", &root_path, "restore", "--staged", "--", clean])
            .output()
    }
    .map_err(|e| e.to_string())?;

    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }
    Ok(())
}
