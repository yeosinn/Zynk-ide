use crate::cmd_util::silent_command;
use serde::Serialize;
use serde_json::Value;
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceSearchMatch {
    pub path: String,
    pub line: usize,
    pub column: usize,
    pub preview: String,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceContextFile {
    pub path: String,
    pub content: String,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct CodeSnippetFile {
    pub name: String,
    pub path: String,
    pub raw_json: String,
}

fn is_ignored_dir(name: &str) -> bool {
    matches!(
        name,
        "node_modules" | ".git" | "target" | "dist" | "build" | ".next" | ".turbo" | ".zynk"
    )
}

fn collect_files_recursive(dir: &Path, root: &Path, out: &mut Vec<PathBuf>, limit: usize) {
    if out.len() >= limit {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    let mut items: Vec<_> = entries.flatten().collect();
    items.sort_by_key(|e| e.file_name());

    for entry in items {
        if out.len() >= limit {
            break;
        }
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();
        if path.is_dir() {
            if !is_ignored_dir(&name) && (dir == root || !name.starts_with('.')) {
                collect_files_recursive(&path, root, out, limit);
            }
        } else if path.is_file() {
            out.push(path);
        }
    }
}

fn is_text_extension(path: &Path) -> bool {
    let ext = path
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_lowercase();
    matches!(
        ext.as_str(),
        "ts" | "tsx"
            | "js"
            | "jsx"
            | "mjs"
            | "cjs"
            | "json"
            | "rs"
            | "py"
            | "go"
            | "md"
            | "txt"
            | "css"
            | "html"
            | "toml"
            | "yaml"
            | "yml"
            | "sql"
            | "sh"
            | "ps1"
            | "env"
    )
}

#[tauri::command]
pub fn search_workspace_files(
    root_path: String,
    query: String,
    case_sensitive: Option<bool>,
) -> Result<Vec<WorkspaceSearchMatch>, String> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok(Vec::new());
    }
    let root = Path::new(&root_path);
    if !root.is_dir() {
        return Err("Workspace folder does not exist".to_string());
    }

    let sensitive = case_sensitive.unwrap_or(false);
    let needle = if sensitive {
        trimmed.to_string()
    } else {
        trimmed.to_lowercase()
    };

    let mut files = Vec::new();
    collect_files_recursive(root, root, &mut files, 1500);

    let mut matches = Vec::new();
    for path in files {
        if !is_text_extension(&path) {
            continue;
        }
        let Ok(meta) = fs::metadata(&path) else {
            continue;
        };
        if meta.len() > 256 * 1024 {
            continue;
        }
        let Ok(content) = fs::read_to_string(&path) else {
            continue;
        };
        let rel = path
            .strip_prefix(root)
            .map(|p| p.to_string_lossy().replace('\\', "/"))
            .unwrap_or_else(|_| path.to_string_lossy().to_string());

        for (idx, line_text) in content.lines().enumerate() {
            let haystack = if sensitive {
                line_text.to_string()
            } else {
                line_text.to_lowercase()
            };
            if let Some(byte_pos) = haystack.find(&needle) {
                let column = haystack[..byte_pos].chars().count() + 1;
                let preview: String = line_text.trim().chars().take(160).collect();
                matches.push(WorkspaceSearchMatch {
                    path: rel.clone(),
                    line: idx + 1,
                    column,
                    preview,
                });
                if matches.len() >= 200 {
                    return Ok(matches);
                }
            }
        }
    }

    Ok(matches)
}

#[tauri::command]
pub fn load_workspace_ts_context(root_path: String) -> Result<Vec<WorkspaceContextFile>, String> {
    let root = Path::new(&root_path);
    if !root.is_dir() {
        return Err("Workspace folder does not exist".to_string());
    }

    let mut files = Vec::new();
    collect_files_recursive(root, root, &mut files, 800);

    let mut context_files = Vec::new();
    for path in files {
        let name = path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("")
            .to_lowercase();
        let ext = path
            .extension()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_lowercase();

        let relevant = matches!(ext.as_str(), "ts" | "tsx" | "js" | "jsx" | "mjs")
            || name == "tsconfig.json"
            || name == "package.json";
        if !relevant || name == "package-lock.json" {
            continue;
        }
        let Ok(meta) = fs::metadata(&path) else {
            continue;
        };
        if meta.len() > 120 * 1024 {
            continue;
        }
        let Ok(content) = fs::read_to_string(&path) else {
            continue;
        };
        let rel = path
            .strip_prefix(root)
            .map(|p| p.to_string_lossy().replace('\\', "/"))
            .unwrap_or_else(|_| path.to_string_lossy().to_string());

        context_files.push(WorkspaceContextFile { path: rel, content });
        if context_files.len() >= 60 {
            break;
        }
    }

    // Include key React/DOM declaration files from node_modules if present so JSX & React imports resolve cleanly
    for dts_rel in [
        "node_modules/@types/react/index.d.ts",
        "node_modules/@types/react/jsx-runtime.d.ts",
        "node_modules/@types/react/global.d.ts",
        "node_modules/@types/react-dom/index.d.ts",
        "node_modules/@types/react-dom/client.d.ts",
    ] {
        let candidate = root.join(dts_rel);
        if let Ok(meta) = fs::metadata(&candidate) {
            if meta.len() <= 350 * 1024 {
                if let Ok(content) = fs::read_to_string(&candidate) {
                    context_files.push(WorkspaceContextFile {
                        path: dts_rel.to_string(),
                        content,
                    });
                }
            }
        }
    }

    // Also load self-contained .d.ts entry files for packages listed in package.json when node_modules exists
    if root.join("node_modules").is_dir() {
        if let Some(pkg_ctx) = context_files
            .iter()
            .find(|c| c.path.eq_ignore_ascii_case("package.json"))
            .cloned()
        {
            if let Ok(pkg_val) = serde_json::from_str::<Value>(&pkg_ctx.content) {
                let mut pkg_names: HashSet<String> = HashSet::new();
                for section in ["dependencies", "devDependencies", "peerDependencies"] {
                    if let Some(obj) = pkg_val.get(section).and_then(|v| v.as_object()) {
                        for k in obj.keys() {
                            if !k.starts_with("@types/") && k != "react" && k != "react-dom" {
                                pkg_names.insert(k.clone());
                            }
                        }
                    }
                }
                let mut loaded_pkg_dts = 0usize;
                for pkg_name in pkg_names {
                    if loaded_pkg_dts >= 35 {
                        break;
                    }
                    let pkg_dir = root.join("node_modules").join(&pkg_name);
                    let mut candidate_rel: Option<String> = None;
                    if let Ok(sub_pkg_raw) = fs::read_to_string(pkg_dir.join("package.json")) {
                        if let Ok(sub_val) = serde_json::from_str::<Value>(&sub_pkg_raw) {
                            let explicit = sub_val
                                .get("types")
                                .or_else(|| sub_val.get("typings"))
                                .and_then(|v| v.as_str())
                                .map(|s| s.trim_start_matches("./").to_string());
                            if let Some(rel) = explicit {
                                candidate_rel = Some(rel);
                            }
                        }
                    }
                    let fallbacks = [
                        candidate_rel,
                        Some("index.d.ts".to_string()),
                        Some("dist/index.d.ts".to_string()),
                    ];
                    for rel_opt in fallbacks.into_iter().flatten() {
                        let dts_path = pkg_dir.join(&rel_opt);
                        if let Ok(meta) = fs::metadata(&dts_path) {
                            if meta.len() <= 220 * 1024 {
                                if let Ok(content) = fs::read_to_string(&dts_path) {
                                    // Skip files that depend on relative sub-declaration imports not bundled here
                                    let has_rel = content.contains("from './")
                                        || content.contains("from \"./")
                                        || content.contains("from '../")
                                        || content.contains("from \"../")
                                        || content.contains("reference path=");
                                    if !has_rel {
                                        let virtual_rel = format!(
                                            "node_modules/{}/{}",
                                            pkg_name,
                                            rel_opt.replace('\\', "/")
                                        );
                                        context_files.push(WorkspaceContextFile {
                                            path: virtual_rel,
                                            content,
                                        });
                                        loaded_pkg_dts += 1;
                                        break;
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    Ok(context_files)
}

#[tauri::command]
pub fn load_workspace_snippets(root_path: String) -> Result<Vec<CodeSnippetFile>, String> {
    let root = Path::new(&root_path);
    if !root.is_dir() {
        return Err("Workspace folder does not exist".to_string());
    }

    let dirs = [root.join(".vscode"), root.join(".zynk")];
    let mut results = Vec::new();

    for dir in dirs {
        let Ok(entries) = fs::read_dir(&dir) else {
            continue;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_file() {
                continue;
            }
            let file_name = entry.file_name().to_string_lossy().to_string();
            if !file_name.ends_with(".code-snippets") {
                continue;
            }
            if let Ok(raw_json) = fs::read_to_string(&path) {
                let rel = path
                    .strip_prefix(root)
                    .map(|p| p.to_string_lossy().replace('\\', "/"))
                    .unwrap_or(file_name.clone());
                results.push(CodeSnippetFile {
                    name: file_name,
                    path: rel,
                    raw_json,
                });
            }
        }
    }

    Ok(results)
}

fn clean_unc(p: PathBuf) -> PathBuf {
    let s = p.to_string_lossy().to_string();
    PathBuf::from(s.strip_prefix(r"\\?\").unwrap_or(&s))
}

#[tauri::command]
pub fn git_file_diff(root_path: String, rel_path: String) -> Result<(String, String), String> {
    let root = clean_unc(
        Path::new(&root_path)
            .canonicalize()
            .map_err(|e| format!("Invalid root path: {}", e))?,
    );
    let clean_rel = rel_path.trim().replace('\\', "/");
    let effective_rel = clean_rel
        .split(" -> ")
        .last()
        .unwrap_or(&clean_rel)
        .trim_matches('"')
        .to_string();

    let target = root.join(&effective_rel);
    if !target.starts_with(&root) {
        return Err("Path escapes workspace root".to_string());
    }

    let current = fs::read_to_string(&target).unwrap_or_default();

    let head_spec = format!("HEAD:{}", effective_rel);
    let out = silent_command("git")
        .args(["-C", &root.to_string_lossy(), "show", &head_spec])
        .output();

    let original = match out {
        Ok(o) if o.status.success() => String::from_utf8_lossy(&o.stdout).to_string(),
        _ => String::new(),
    };

    Ok((original, current))
}
