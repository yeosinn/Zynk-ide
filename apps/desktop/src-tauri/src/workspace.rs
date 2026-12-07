use crate::cmd_util::silent_command;
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};

const MAX_TREE_ENTRIES: usize = 350;
const MAX_TREE_DEPTH: usize = 4;

pub fn clean_unc_string(path: &Path) -> String {
    let raw = path.to_string_lossy().to_string();
    raw.strip_prefix(r"\\?\").unwrap_or(&raw).to_string()
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TreeEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub children: Vec<TreeEntry>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitSummary {
    pub is_repo: bool,
    pub branch: String,
    pub changed_files: usize,
    pub summary_lines: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveredSkill {
    pub name: String,
    pub path: String,
    pub source: String,
    pub preview: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceExtensionsScan {
    pub skills: Vec<DiscoveredSkill>,
    pub rules_files: Vec<String>,
    pub mcp_config_raw: Option<String>,
}

pub fn resolve_within_root(root_path: &str, target_path: &str) -> Result<PathBuf, String> {
    let root = fs::canonicalize(root_path).map_err(|e| format!("Carpeta raíz inválida: {e}"))?;
    let target = PathBuf::from(target_path);
    let resolved = if target.exists() {
        fs::canonicalize(&target).map_err(|e| format!("Ruta inválida: {e}"))?
    } else {
        let parent = target
            .parent()
            .ok_or_else(|| "Ruta padre inválida".to_string())?;
        let canon_parent =
            fs::canonicalize(parent).map_err(|e| format!("Directorio padre inválido: {e}"))?;
        let file_name = target
            .file_name()
            .ok_or_else(|| "Nombre de archivo inválido".to_string())?;
        canon_parent.join(file_name)
    };

    if !resolved.starts_with(&root) {
        return Err("Acceso denegado fuera del workspace abierto".to_string());
    }
    Ok(resolved)
}

fn should_skip_dir(name: &str) -> bool {
    matches!(
        name,
        "node_modules" | ".git" | "target" | "dist" | "build" | ".next" | ".turbo" | "__pycache__"
    )
}

fn read_tree_recursive(dir: &Path, depth: usize, counter: &mut usize) -> Vec<TreeEntry> {
    if depth > MAX_TREE_DEPTH || *counter >= MAX_TREE_ENTRIES {
        return Vec::new();
    }

    let Ok(entries) = fs::read_dir(dir) else {
        return Vec::new();
    };

    let mut dirs = Vec::new();
    let mut files = Vec::new();

    for entry in entries.flatten() {
        if *counter >= MAX_TREE_ENTRIES {
            break;
        }
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();
        let is_dir = path.is_dir();

        if is_dir && should_skip_dir(&name) {
            continue;
        }

        *counter += 1;
        if is_dir {
            let children = read_tree_recursive(&path, depth + 1, counter);
            dirs.push(TreeEntry {
                name,
                path: clean_unc_string(&path),
                is_dir: true,
                children,
            });
        } else {
            files.push(TreeEntry {
                name,
                path: clean_unc_string(&path),
                is_dir: false,
                children: Vec::new(),
            });
        }
    }

    dirs.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    files.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    dirs.extend(files);
    dirs
}

#[tauri::command]
pub fn pick_workspace_folder() -> Option<String> {
    rfd::FileDialog::new()
        .set_title("Seleccionar carpeta en ZynkIDE")
        .pick_folder()
        .map(|p| p.to_string_lossy().to_string())
}

#[tauri::command]
pub fn list_workspace_tree(root_path: String) -> Result<Vec<TreeEntry>, String> {
    let root = fs::canonicalize(&root_path).map_err(|e| format!("No se pudo abrir la carpeta: {e}"))?;
    let mut counter = 0usize;
    Ok(read_tree_recursive(&root, 0, &mut counter))
}

#[tauri::command]
pub fn read_workspace_file(root_path: String, file_path: String) -> Result<String, String> {
    let resolved = resolve_within_root(&root_path, &file_path)?;
    let meta = fs::metadata(&resolved).map_err(|e| format!("Error leyendo archivo: {e}"))?;
    if meta.len() > 2 * 1024 * 1024 {
        return Err("El archivo supera el límite de 2 MB en el editor".to_string());
    }
    fs::read_to_string(&resolved).map_err(|e| format!("No se pudo leer como texto UTF-8: {e}"))
}

#[tauri::command]
pub fn write_workspace_file(root_path: String, file_path: String, content: String) -> Result<(), String> {
    let resolved = resolve_within_root(&root_path, &file_path)?;
    fs::write(&resolved, content.as_bytes()).map_err(|e| format!("No se pudo guardar: {e}"))
}

#[tauri::command]
pub fn create_workspace_entry(
    root_path: String,
    name: String,
    is_dir: bool,
) -> Result<String, String> {
    let clean = name.trim().replace("..", "");
    if clean.is_empty() || clean.starts_with('/') || clean.starts_with('\\') {
        return Err("Nombre inválido".to_string());
    }
    let root = fs::canonicalize(&root_path).map_err(|e| format!("Workspace inválido: {e}"))?;
    let target = root.join(clean);
    if target.exists() {
        return Err("Ya existe un elemento con ese nombre".to_string());
    }
    if is_dir {
        fs::create_dir_all(&target).map_err(|e| format!("No se pudo crear carpeta: {e}"))?;
    } else {
        if let Some(parent) = target.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("No se pudo crear subcarpeta: {e}"))?;
        }
        fs::write(&target, b"").map_err(|e| format!("No se pudo crear archivo: {e}"))?;
    }
    Ok(clean_unc_string(&target))
}

#[tauri::command]
pub fn rename_workspace_entry(
    root_path: String,
    old_path: String,
    new_rel_path: String,
) -> Result<String, String> {
    let clean_new = new_rel_path.trim().replace("..", "");
    if clean_new.is_empty() || clean_new.starts_with('/') || clean_new.starts_with('\\') {
        return Err("Nuevo nombre inválido".to_string());
    }
    let root = fs::canonicalize(&root_path).map_err(|e| format!("Workspace inválido: {e}"))?;
    let from = resolve_within_root(&root_path, &old_path)?;
    if from == root {
        return Err("No puedes renombrar la raíz".to_string());
    }
    let to = root.join(clean_new);
    if !to.starts_with(&root) {
        return Err("La ruta destino sale del proyecto".to_string());
    }
    if to.exists() {
        return Err("Ya existe un elemento con ese nombre".to_string());
    }
    if let Some(parent) = to.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::rename(&from, &to).map_err(|e| format!("No se pudo renombrar: {e}"))?;
    Ok(clean_unc_string(&to))
}

#[tauri::command]
pub fn move_workspace_entry(
    root_path: String,
    from_path: String,
    target_dir_path: String,
) -> Result<String, String> {
    let root = fs::canonicalize(&root_path).map_err(|e| format!("Workspace inválido: {e}"))?;
    let from = resolve_within_root(&root_path, &from_path)?;
    if from == root {
        return Err("No puedes mover la carpeta raíz".to_string());
    }
    let dest_dir = if target_dir_path.trim().is_empty() {
        root.clone()
    } else {
        resolve_within_root(&root_path, &target_dir_path)?
    };
    if !dest_dir.is_dir() {
        return Err("La carpeta destino no es un directorio".to_string());
    }
    if from.is_dir() && dest_dir.starts_with(&from) {
        return Err("No puedes mover una carpeta dentro de sí misma".to_string());
    }
    let name = from
        .file_name()
        .ok_or_else(|| "Nombre de origen inválido".to_string())?;
    let to = dest_dir.join(name);
    if to == from {
        return Ok(clean_unc_string(&from));
    }
    if to.exists() {
        return Err("Ya existe un archivo o carpeta con ese nombre en el destino".to_string());
    }
    fs::rename(&from, &to).map_err(|e| format!("No se pudo mover: {e}"))?;
    Ok(clean_unc_string(&to))
}

#[tauri::command]
pub fn delete_workspace_entry(root_path: String, target_path: String) -> Result<(), String> {
    let root = fs::canonicalize(&root_path).map_err(|e| format!("Workspace inválido: {e}"))?;
    let resolved = resolve_within_root(&root_path, &target_path)?;
    if resolved == root {
        return Err("No puedes eliminar la carpeta raíz del workspace".to_string());
    }
    if resolved.is_dir() {
        fs::remove_dir_all(&resolved).map_err(|e| format!("Error eliminando carpeta: {e}"))?;
    } else {
        fs::remove_file(&resolved).map_err(|e| format!("Error eliminando archivo: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
pub fn create_project_from_template(
    parent_dir: String,
    project_name: String,
    template_id: String,
) -> Result<String, String> {
    let safe_name: String = project_name
        .trim()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect();
    if safe_name.is_empty() {
        return Err("Nombre de proyecto inválido (usa letras, números o guiones)".to_string());
    }

    let project_dir = PathBuf::from(&parent_dir).join(&safe_name);
    if project_dir.exists() {
        return Err("Ya existe una carpeta con ese nombre".to_string());
    }
    fs::create_dir_all(&project_dir).map_err(|e| format!("Error creando carpeta: {e}"))?;

    let pkg_json = match template_id.as_str() {
        "discord-bot" => format!(
            "{{\n  \"name\": \"{safe_name}\",\n  \"version\": \"1.0.0\",\n  \"type\": \"module\",\n  \"scripts\": {{\n    \"start\": \"node index.mjs\"\n  }},\n  \"dependencies\": {{\n    \"discord.js\": \"^14.18.0\"\n  }}\n}}\n"
        ),
        _ => format!(
            "{{\n  \"name\": \"{safe_name}\",\n  \"version\": \"1.0.0\",\n  \"type\": \"module\",\n  \"scripts\": {{\n    \"start\": \"node index.mjs\"\n  }}\n}}\n"
        ),
    };

    let entry_code = match template_id.as_str() {
        "http-api" => {
            r#"import http from 'node:http';

const PORT = 4100;

const server = http.createServer((req, res) => {
  res.setHeader('Content-Type', 'application/json');
  if (req.url === '/health') {
    res.end(JSON.stringify({ ok: true, service: 'mini-api', time: new Date().toISOString() }));
    return;
  }
  res.end(JSON.stringify({ message: 'Hola desde tu Mini API local en ZynkIDE', path: req.url }));
});

server.listen(PORT, () => {
  console.log(`API escuchando en http://localhost:${PORT}`);
});
"#
        }
        "discord-bot" => {
            r#"// Bot local creado con ZynkIDE
// 1. Ejecuta "npm install" en la terminal inferior
// 2. Añade tu token en .env o variable DISCORD_TOKEN y pulsa Start

const prefix = '!';

export function routeCommand(content) {
  if (!content.startsWith(prefix)) return null;
  const [cmd, ...args] = content.slice(prefix.length).trim().split(/\s+/);
  if (cmd === 'ping') return 'Pong desde ZynkIDE!';
  if (cmd === 'echo') return args.join(' ') || 'Escribe algo después de !echo';
  return `Comando desconocido: ${cmd}`;
}

console.log('Simulación local:');
console.log('!ping ->', routeCommand('!ping'));
console.log('!echo hola ->', routeCommand('!echo hola'));
"#
        }
        _ => {
            r#"import fs from 'node:fs';

console.log('¡Proyecto CLI iniciado en ZynkIDE!');
const files = fs.readdirSync('.');
console.log('Archivos en esta carpeta:', files);
"#
        }
    };

    let readme = format!(
        "# {safe_name}\n\nProyecto creado con **ZynkIDE** (Plantilla: `{template_id}`).\n\n```bash\nnode index.mjs\n```\n"
    );

    fs::write(project_dir.join("package.json"), pkg_json)
        .map_err(|e| format!("Error creando package.json: {e}"))?;
    fs::write(project_dir.join("index.mjs"), entry_code)
        .map_err(|e| format!("Error creando index.mjs: {e}"))?;
    fs::write(project_dir.join("README.md"), readme)
        .map_err(|e| format!("Error creando README.md: {e}"))?;
    fs::write(project_dir.join(".gitignore"), "node_modules/\n.env\n")
        .map_err(|e| format!("Error creando .gitignore: {e}"))?;

    Ok(project_dir.to_string_lossy().to_string())
}

#[tauri::command]
pub fn git_workspace_status(root_path: String) -> Result<GitSummary, String> {
    let root = fs::canonicalize(&root_path).map_err(|e| format!("Workspace inválido: {e}"))?;
    if !root.join(".git").exists() {
        return Ok(GitSummary {
            is_repo: false,
            branch: String::new(),
            changed_files: 0,
            summary_lines: Vec::new(),
        });
    }

    let branch_out = silent_command("git")
        .args(["rev-parse", "--abbrev-ref", "HEAD"])
        .current_dir(&root)
        .output()
        .map_err(|e| format!("Git no disponible: {e}"))?;
    let branch = String::from_utf8_lossy(&branch_out.stdout).trim().to_string();

    let status_out = silent_command("git")
        .args(["status", "--short"])
        .current_dir(&root)
        .output()
        .map_err(|e| format!("Error ejecutando git status: {e}"))?;
    let lines: Vec<String> = String::from_utf8_lossy(&status_out.stdout)
        .lines()
        .map(|l| l.to_string())
        .collect();

    Ok(GitSummary {
        is_repo: true,
        branch: if branch.is_empty() { "main".to_string() } else { branch },
        changed_files: lines.len(),
        summary_lines: lines.into_iter().take(20).collect(),
    })
}

#[tauri::command]
pub fn git_init_and_commit(root_path: String, message: String) -> Result<String, String> {
    let root = fs::canonicalize(&root_path).map_err(|e| format!("Workspace inválido: {e}"))?;
    if !root.join(".git").exists() {
        let init = silent_command("git")
            .args(["init", "-b", "main"])
            .current_dir(&root)
            .output()
            .map_err(|e| format!("Error ejecutando git init: {e}"))?;
        if !init.status.success() {
            return Err(String::from_utf8_lossy(&init.stderr).to_string());
        }
    }

    let add = silent_command("git")
        .args(["add", "."])
        .current_dir(&root)
        .output()
        .map_err(|e| format!("Error en git add: {e}"))?;
    if !add.status.success() {
        return Err(String::from_utf8_lossy(&add.stderr).to_string());
    }

    let commit_msg = if message.trim().is_empty() {
        "feat: project update from ZynkIDE".to_string()
    } else {
        message
    };

    let commit = silent_command("git")
        .args(["commit", "-m", &commit_msg])
        .current_dir(&root)
        .output()
        .map_err(|e| format!("Error en git commit: {e}"))?;

    let out = String::from_utf8_lossy(&commit.stdout).to_string();
    let err = String::from_utf8_lossy(&commit.stderr).to_string();
    if !commit.status.success() {
        return Err(format!("{out}\n{err}").trim().to_string());
    }
    Ok(out)
}

#[tauri::command]
pub fn scan_workspace_extensions(root_path: String) -> Result<WorkspaceExtensionsScan, String> {
    let root = fs::canonicalize(&root_path).map_err(|e| format!("Workspace inválido: {e}"))?;
    let mut skills = Vec::new();
    let mut rules_files = Vec::new();

    for (rel_dir, source_label) in [
        (".agents/skills", "antigravity"),
        (".agent/skills", "antigravity"),
        (".zynk/skills", "zynk"),
    ] {
        let skills_root = root.join(rel_dir);
        if let Ok(entries) = fs::read_dir(&skills_root) {
            for entry in entries.flatten() {
                let skill_file = entry.path().join("SKILL.md");
                if skill_file.is_file() {
                    if let Ok(content) = fs::read_to_string(&skill_file) {
                        let name = entry.file_name().to_string_lossy().to_string();
                        let preview: String = content.lines().take(12).collect::<Vec<_>>().join("\n");
                        skills.push(DiscoveredSkill {
                            name,
                            path: skill_file.to_string_lossy().to_string(),
                            source: source_label.to_string(),
                            preview,
                        });
                    }
                }
            }
        }
    }

    for rule_name in ["AGENTS.md", ".cursorrules", ".zynk/rules.md"] {
        if root.join(rule_name).is_file() {
            rules_files.push(rule_name.to_string());
        }
    }

    let mut mcp_config_raw = None;
    for mcp_file in [".zynk/mcp.json", ".mcp.json", "mcp_config.json"] {
        let p = root.join(mcp_file);
        if p.is_file() {
            if let Ok(raw) = fs::read_to_string(p) {
                mcp_config_raw = Some(raw);
                break;
            }
        }
    }

    Ok(WorkspaceExtensionsScan {
        skills,
        rules_files,
        mcp_config_raw,
    })
}

#[tauri::command]
pub fn save_ai_checkpoint(
    root_path: String,
    file_path: String,
    previous_content: String,
) -> Result<String, String> {
    let root = fs::canonicalize(&root_path).map_err(|e| format!("Workspace inválido: {e}"))?;
    let resolved = resolve_within_root(&root_path, &file_path)?;
    let cp_dir = root.join(".zynk").join("checkpoints");
    fs::create_dir_all(&cp_dir).map_err(|e| format!("Error creando checkpoints: {e}"))?;

    let file_name = resolved
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "file".to_string());
    let ts = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);

    let cp_path = cp_dir.join(format!("{ts}_{file_name}.bak"));
    fs::write(&cp_path, previous_content.as_bytes())
        .map_err(|e| format!("No se pudo guardar checkpoint: {e}"))?;
    Ok(cp_path.to_string_lossy().to_string())
}
