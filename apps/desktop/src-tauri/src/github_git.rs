use crate::cmd_util::silent_command;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitCommitFileChange {
    pub status: String,
    pub path: String,
}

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

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitCommitEntry {
    pub hash: String,
    pub short_hash: String,
    pub author: String,
    pub relative_date: String,
    pub message: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitAheadBehind {
    pub ahead: u32,
    pub behind: u32,
    pub has_remote: bool,
    pub remote_url: Option<String>,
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
        silent_command("git")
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
    let s1 = silent_command("git")
        .args(["config", "--global", "user.name", clean_name])
        .status()
        .map_err(|e| e.to_string())?;
    let s2 = silent_command("git")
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
    let out = silent_command("curl")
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
    let out = silent_command("curl")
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

    let mut cmd = silent_command("git");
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
    let mut cmd = silent_command("git");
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
    let mut cmd = silent_command("git");
    let _guard = attach_git_auth(&mut cmd, pat_token.as_deref());
    let out = cmd
        .args(["-C", &root_path, "push"])
        .output()
        .map_err(|e| format!("git push error: {}", e))?;

    if out.status.success() {
        let msg = format!(
            "{}\n{}",
            String::from_utf8_lossy(&out.stdout),
            String::from_utf8_lossy(&out.stderr)
        )
        .trim()
        .to_string();
        return Ok(if msg.is_empty() { "Push completado".to_string() } else { msg });
    }

    let stderr_first = String::from_utf8_lossy(&out.stderr).trim().to_string();
    if stderr_first.contains("no upstream branch") || stderr_first.contains("--set-upstream") {
        let mut retry = silent_command("git");
        let _guard2 = attach_git_auth(&mut retry, pat_token.as_deref());
        let retry_out = retry
            .args(["-C", &root_path, "push", "-u", "origin", "HEAD"])
            .output()
            .map_err(|e| format!("git push error: {}", e))?;
        let retry_msg = format!(
            "{}\n{}",
            String::from_utf8_lossy(&retry_out.stdout),
            String::from_utf8_lossy(&retry_out.stderr)
        )
        .trim()
        .to_string();
        if retry_out.status.success() {
            return Ok(if retry_msg.is_empty() { "Rama publicada en origin".to_string() } else { retry_msg });
        }
        return Err(retry_msg);
    }

    Err(stderr_first)
}

#[tauri::command]
pub fn git_list_branches(root_path: String) -> Result<GitBranchList, String> {
    let curr_out = silent_command("git")
        .args(["-C", &root_path, "rev-parse", "--abbrev-ref", "HEAD"])
        .output()
        .map_err(|e| e.to_string())?;
    let current = String::from_utf8_lossy(&curr_out.stdout).trim().to_string();

    let all_out = silent_command("git")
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

    let out = silent_command("git")
        .args(&args)
        .output()
        .map_err(|e| e.to_string())?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }
    Ok(clean.to_string())
}

#[tauri::command]
pub fn git_stash_action(root_path: String, action: String) -> Result<String, String> {
    let args: Vec<&str> = match action.as_str() {
        "push" => vec!["-C", &root_path, "stash", "push", "-u", "-m", "ZynkIDE stash"],
        "pop" => vec!["-C", &root_path, "stash", "pop"],
        "list" => vec!["-C", &root_path, "stash", "list", "--oneline"],
        _ => return Err("Acción stash no soportada".to_string()),
    };
    let out = silent_command("git")
        .args(&args)
        .output()
        .map_err(|e| e.to_string())?;
    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
        let stdout = String::from_utf8_lossy(&out.stdout).trim().to_string();
        return Err(if err.is_empty() { stdout } else { err });
    }
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

#[tauri::command]
pub fn git_stage_file(root_path: String, rel_path: String, stage: bool) -> Result<(), String> {
    let clean = rel_path.trim();
    if clean.is_empty() || clean.starts_with('-') {
        return Err("Ruta de archivo inválida".to_string());
    }
    let out = if stage {
        silent_command("git")
            .args(["-C", &root_path, "add", "--", clean])
            .output()
    } else {
        silent_command("git")
            .args(["-C", &root_path, "restore", "--staged", "--", clean])
            .output()
    }
    .map_err(|e| e.to_string())?;

    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }
    Ok(())
}

#[tauri::command]
pub fn git_discard_file(root_path: String, rel_path: String) -> Result<(), String> {
    let clean = rel_path.trim();
    if clean.is_empty() || clean.starts_with('-') {
        return Err("Ruta de archivo inválida".to_string());
    }
    let out = silent_command("git")
        .args(["-C", &root_path, "checkout", "--", clean])
        .output()
        .map_err(|e| e.to_string())?;
    if !out.status.success() {
        let clean_out = silent_command("git")
            .args(["-C", &root_path, "clean", "-f", "--", clean])
            .output()
            .map_err(|e| e.to_string())?;
        if !clean_out.status.success() {
            return Err(String::from_utf8_lossy(&clean_out.stderr).trim().to_string());
        }
    }
    Ok(())
}

#[tauri::command]
pub fn git_commit_history(root_path: String, limit: Option<u32>) -> Result<Vec<GitCommitEntry>, String> {
    let max_count = limit.unwrap_or(15).clamp(1, 50).to_string();
    let out = silent_command("git")
        .args([
            "-C",
            &root_path,
            "log",
            "-n",
            &max_count,
            "--pretty=format:%H\x1f%h\x1f%an\x1f%ar\x1f%s",
        ])
        .output()
        .map_err(|e| e.to_string())?;
    if !out.status.success() {
        return Ok(Vec::new());
    }
    let text = String::from_utf8_lossy(&out.stdout);
    let mut commits = Vec::new();
    for line in text.lines() {
        let parts: Vec<&str> = line.split('\x1f').collect();
        if parts.len() >= 5 {
            commits.push(GitCommitEntry {
                hash: parts[0].to_string(),
                short_hash: parts[1].to_string(),
                author: parts[2].to_string(),
                relative_date: parts[3].to_string(),
                message: parts[4..].join(" "),
            });
        }
    }
    Ok(commits)
}

#[tauri::command]
pub fn git_commit_diff(root_path: String, hash: String) -> Result<String, String> {
    let clean = hash.trim();
    if clean.is_empty() || !clean.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("Hash de commit inválido".to_string());
    }
    let out = silent_command("git")
        .args(["-C", &root_path, "show", "--stat", "--patch", "--no-color", clean])
        .output()
        .map_err(|e| e.to_string())?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }
    Ok(String::from_utf8_lossy(&out.stdout).to_string())
}

#[tauri::command]
pub fn git_ahead_behind(root_path: String) -> Result<GitAheadBehind, String> {
    let remote_out = silent_command("git")
        .args(["-C", &root_path, "remote", "get-url", "origin"])
        .output()
        .ok();
    let remote_url = remote_out
        .filter(|o| o.status.success())
        .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
        .filter(|s| !s.is_empty());

    let counts_out = silent_command("git")
        .args([
            "-C",
            &root_path,
            "rev-list",
            "--left-right",
            "--count",
            "HEAD...@{upstream}",
        ])
        .output()
        .ok();

    let (mut ahead, mut behind) = (0u32, 0u32);
    if let Some(o) = counts_out.filter(|o| o.status.success()) {
        let raw = String::from_utf8_lossy(&o.stdout);
        let nums: Vec<&str> = raw.split_whitespace().collect();
        if nums.len() >= 2 {
            ahead = nums[0].parse().unwrap_or(0);
            behind = nums[1].parse().unwrap_or(0);
        }
    }

    Ok(GitAheadBehind {
        ahead,
        behind,
        has_remote: remote_url.is_some(),
        remote_url,
    })
}

#[tauri::command]
pub fn git_fetch_repo(root_path: String, pat_token: Option<String>) -> Result<String, String> {
    let mut cmd = silent_command("git");
    let _guard = attach_git_auth(&mut cmd, pat_token.as_deref());
    let out = cmd
        .args(["-C", &root_path, "fetch", "--all", "--prune"])
        .output()
        .map_err(|e| format!("git fetch error: {}", e))?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }
    Ok("Fetch completado".to_string())
}

#[tauri::command]
pub fn github_create_repo(
    root_path: Option<String>,
    name: String,
    description: Option<String>,
    private_repo: bool,
    pat_token: String,
) -> Result<GithubRepoSummary, String> {
    let token = pat_token.trim();
    let clean_name = name.trim();
    if token.is_empty() || clean_name.is_empty() {
        return Err("Necesitas token de GitHub y nombre del repositorio".to_string());
    }
    let body = serde_json::json!({
        "name": clean_name,
        "description": description.unwrap_or_default(),
        "private": private_repo,
    })
    .to_string();

    let out = silent_command("curl")
        .args([
            "-sS",
            "-X",
            "POST",
            "-H",
            "Accept: application/vnd.github+json",
            "-H",
            "User-Agent: ZynkIDE",
            "-H",
            &format!("Authorization: Bearer {}", token),
            "-H",
            "Content-Type: application/json",
            "-d",
            &body,
            "https://api.github.com/user/repos",
        ])
        .output()
        .map_err(|e| format!("Error llamando a GitHub API: {}", e))?;

    if !out.status.success() {
        return Err("Error creando repositorio en GitHub".to_string());
    }

    #[derive(Deserialize)]
    struct RawCreateRepo {
        full_name: Option<String>,
        clone_url: Option<String>,
        private: Option<bool>,
        default_branch: Option<String>,
        updated_at: Option<String>,
        message: Option<String>,
    }

    let parsed: RawCreateRepo = serde_json::from_slice(&out.stdout)
        .map_err(|_| "Respuesta inesperada de GitHub API".to_string())?;
    let clone_url = match parsed.clone_url {
        Some(u) => u,
        None => {
            return Err(parsed
                .message
                .unwrap_or_else(|| "No se pudo crear el repositorio en GitHub".to_string()));
        }
    };

    if let Some(ref root) = root_path {
        let clean_root = root.trim();
        if !clean_root.is_empty() {
            if !Path::new(clean_root).join(".git").exists() {
                let _ = silent_command("git").args(["-C", clean_root, "init"]).output();
                let _ = silent_command("git").args(["-C", clean_root, "add", "-A"]).output();
                let _ = silent_command("git")
                    .args(["-C", clean_root, "commit", "-m", "Initial commit from ZynkIDE"])
                    .output();
            }
            let _ = silent_command("git")
                .args(["-C", clean_root, "remote", "remove", "origin"])
                .output();
            let _ = silent_command("git")
                .args(["-C", clean_root, "remote", "add", "origin", &clone_url])
                .output();
            let mut push_cmd = silent_command("git");
            let _guard = attach_git_auth(&mut push_cmd, Some(token));
            let _ = push_cmd
                .args(["-C", clean_root, "push", "-u", "origin", "HEAD"])
                .output();
        }
    }

    Ok(GithubRepoSummary {
        full_name: parsed.full_name.unwrap_or_else(|| clean_name.to_string()),
        clone_url,
        private: parsed.private.unwrap_or(private_repo),
        default_branch: parsed.default_branch.unwrap_or_else(|| "main".to_string()),
        updated_at: parsed.updated_at.unwrap_or_default(),
    })
}

#[tauri::command]
pub fn git_commit_files(root_path: String, hash: String) -> Result<Vec<GitCommitFileChange>, String> {
    let clean = hash.trim();
    if clean.is_empty() || !clean.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("Hash de commit inválido".to_string());
    }
    let out = silent_command("git")
        .args([
            "-C",
            &root_path,
            "diff-tree",
            "--root",
            "--no-commit-id",
            "--name-status",
            "-r",
            clean,
        ])
        .output()
        .map_err(|e| e.to_string())?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }
    let text = String::from_utf8_lossy(&out.stdout);
    let mut items = Vec::new();
    for line in text.lines() {
        let mut parts = line.splitn(2, '\t');
        if let (Some(st), Some(p)) = (parts.next(), parts.next()) {
            let trimmed_p = p.trim();
            if !trimmed_p.is_empty() {
                items.push(GitCommitFileChange {
                    status: st.trim().chars().next().unwrap_or('M').to_string(),
                    path: trimmed_p.to_string(),
                });
            }
        }
    }
    Ok(items)
}

#[tauri::command]
pub fn git_commit_file_diff(
    root_path: String,
    hash: String,
    rel_path: String,
) -> Result<(String, String), String> {
    let clean_hash = hash.trim();
    let clean_rel = rel_path.trim().replace('\\', "/");
    if clean_hash.is_empty() || !clean_hash.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("Hash de commit inválido".to_string());
    }
    if clean_rel.is_empty() || clean_rel.starts_with('-') {
        return Err("Ruta inválida".to_string());
    }

    let parent_spec = format!("{clean_hash}^:{clean_rel}");
    let commit_spec = format!("{clean_hash}:{clean_rel}");

    let before_out = silent_command("git")
        .args(["-C", &root_path, "show", &parent_spec])
        .output()
        .ok();
    let after_out = silent_command("git")
        .args(["-C", &root_path, "show", &commit_spec])
        .output()
        .ok();

    let before = before_out
        .filter(|o| o.status.success())
        .map(|o| String::from_utf8_lossy(&o.stdout).to_string())
        .unwrap_or_default();
    let after = after_out
        .filter(|o| o.status.success())
        .map(|o| String::from_utf8_lossy(&o.stdout).to_string())
        .unwrap_or_default();

    Ok((before, after))
}

#[tauri::command]
pub fn git_init_recommended(
    root_path: String,
    create_gitignore: bool,
    initial_commit: bool,
) -> Result<String, String> {
    let clean = root_path.trim().strip_prefix(r"\\?\").unwrap_or(root_path.trim());
    let root = Path::new(clean);
    if !root.is_dir() {
        return Err("Carpeta de proyecto inválida".to_string());
    }

    if create_gitignore && !root.join(".gitignore").exists() {
        let mut ignore = String::from("# ZynkIDE recommended .gitignore\n.env\n.env.*\n.DS_Store\nThumbs.db\n");
        if root.join("package.json").is_file() {
            ignore.push_str("node_modules/\ndist/\nbuild/\n.vite/\n*.log\n");
        }
        if root.join("Cargo.toml").is_file() || root.join("src-tauri").is_dir() {
            ignore.push_str("target/\n");
        }
        if root.join("requirements.txt").is_file() || root.join("pyproject.toml").is_file() {
            ignore.push_str("__pycache__/\n.venv/\nvenv/\n*.pyc\n");
        }
        let _ = fs::write(root.join(".gitignore"), ignore);
    }

    if !root.join(".git").exists() {
        let init = silent_command("git")
            .args(["-C", clean, "init", "-b", "main"])
            .output()
            .map_err(|e| format!("No se pudo ejecutar git init: {e}"))?;
        if !init.status.success() {
            let fallback = silent_command("git")
                .args(["-C", clean, "init"])
                .output()
                .map_err(|e| e.to_string())?;
            if !fallback.status.success() {
                return Err(String::from_utf8_lossy(&fallback.stderr).trim().to_string());
            }
        }
    }

    if initial_commit {
        let _ = silent_command("git").args(["-C", clean, "add", "-A"]).output();
        let c = silent_command("git")
            .args(["-C", clean, "commit", "-m", "chore: initial commit from ZynkIDE"])
            .output()
            .map_err(|e| e.to_string())?;
        if !c.status.success() {
            let err_txt = String::from_utf8_lossy(&c.stderr).trim().to_string();
            return Ok(format!("Repositorio Git creado en main (commit pendiente: {err_txt})"));
        }
    }

    Ok("Repositorio Git inicializado en rama main".to_string())
}
