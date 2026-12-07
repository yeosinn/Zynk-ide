use serde::Serialize;
use std::path::Path;
use std::process::{Command, Stdio};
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

fn normalize_git_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.starts_with('-') || trimmed.chars().any(char::is_whitespace) {
        return Err("URL o slug owner/repo de GitHub inválido".to_string());
    }
    if trimmed.contains("://") || trimmed.starts_with("git@") {
        return Ok(trimmed.to_string());
    }
    // Accept concise "owner/repo" syntax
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
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.' { c } else { '-' })
        .collect();
    if sanitized.is_empty() {
        "cloned-repo".to_string()
    } else {
        sanitized
    }
}

#[tauri::command]
pub fn git_clone_repo(
    app: AppHandle,
    url_or_slug: String,
    dest_parent: String,
    branch: Option<String>,
    shallow: Option<bool>,
) -> Result<String, String> {
    let url = normalize_git_url(&url_or_slug)?;
    let parent = Path::new(dest_parent.trim());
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

    Ok(target_dir.to_string_lossy().to_string())
}

#[tauri::command]
pub fn git_pull_repo(root_path: String) -> Result<String, String> {
    let out = Command::new("git")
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
pub fn git_push_repo(root_path: String) -> Result<String, String> {
    let out = Command::new("git")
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
