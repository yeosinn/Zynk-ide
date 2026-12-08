use crate::workspace::clean_unc_string;
use serde::Serialize;
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::State;

#[cfg(target_os = "windows")]
use crate::cmd_util::silent_command;

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchTarget {
    pub workspace_root: String,
    pub file_path: Option<String>,
}

pub struct PendingLaunchTarget(pub Mutex<Option<LaunchTarget>>);

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowsContextMenuStatus {
    pub supported: bool,
    pub enabled: bool,
    pub is_debug_build: bool,
    pub current_exe: Option<String>,
    pub registered_exe: Option<String>,
    pub label: Option<String>,
}

const PROJECT_MARKERS: &[&str] = &[
    ".git",
    "package.json",
    "Cargo.toml",
    "pyproject.toml",
    "go.mod",
    "CMakeLists.txt",
    "build.gradle",
    "build.gradle.kts",
    "settings.gradle",
    "pom.xml",
    "fxmanifest.lua",
    ".zynk",
];

#[cfg(target_os = "windows")]
const SHELL_TARGETS: &[(&str, &str)] = &[
    (r"HKCU\Software\Classes\*\shell\ZynkIDE", "%1"),
    (r"HKCU\Software\Classes\Directory\shell\ZynkIDE", "%1"),
    (r"HKCU\Software\Classes\Directory\Background\shell\ZynkIDE", "%V"),
];

fn normalize_cli_path_candidate(raw: &str) -> String {
    let trimmed = raw.trim().trim_matches('"');
    #[cfg(target_os = "windows")]
    {
        // Recover drive roots like "C:" when trailing "\" was stripped by Windows argv quote escaping
        if trimmed.len() == 2 && trimmed.as_bytes()[1] == b':' {
            return format!("{trimmed}\\");
        }
    }
    trimmed.to_string()
}

fn find_project_root_for_file(file: &Path) -> PathBuf {
    let Some(parent) = file.parent() else {
        return file.to_path_buf();
    };
    let mut cursor = Some(parent);
    for _depth in 0..=5 {
        let Some(dir) = cursor else { break };
        if PROJECT_MARKERS.iter().any(|m| dir.join(m).exists()) {
            return dir.to_path_buf();
        }
        cursor = dir.parent();
    }
    parent.to_path_buf()
}

/// Resolves a CLI target path (folder or file) into a `(workspace_root, optional_file_path)`.
pub fn resolve_launch_target_path(raw: &str) -> Option<LaunchTarget> {
    let normalized = normalize_cli_path_candidate(raw);
    if normalized.is_empty() || normalized.starts_with('-') {
        return None;
    }
    let path = PathBuf::from(&normalized);
    if !path.exists() {
        return None;
    }
    let canon = std::fs::canonicalize(&path).unwrap_or(path);
    if canon.is_dir() {
        return Some(LaunchTarget {
            workspace_root: clean_unc_string(&canon),
            file_path: None,
        });
    }
    if canon.is_file() {
        let root = find_project_root_for_file(&canon);
        return Some(LaunchTarget {
            workspace_root: clean_unc_string(&root),
            file_path: Some(clean_unc_string(&canon)),
        });
    }
    None
}

pub fn extract_launch_target_from_args<I>(args: I) -> Option<LaunchTarget>
where
    I: IntoIterator<Item = OsString>,
{
    let current_exe_canon = std::env::current_exe()
        .ok()
        .and_then(|p| std::fs::canonicalize(p).ok());

    for (idx, arg) in args.into_iter().enumerate() {
        let raw = arg.to_string_lossy();
        if idx == 0 {
            if let Some(ref exe) = current_exe_canon {
                if let Ok(canon_arg) = std::fs::canonicalize(raw.as_ref()) {
                    if &canon_arg == exe {
                        continue;
                    }
                }
            }
            if raw.to_ascii_lowercase().ends_with(".exe") {
                continue;
            }
        }
        if let Some(target) = resolve_launch_target_path(&raw) {
            return Some(target);
        }
    }
    None
}

#[tauri::command]
pub fn take_launch_target(state: State<'_, PendingLaunchTarget>) -> Option<LaunchTarget> {
    state.0.lock().ok().and_then(|mut guard| guard.take())
}

#[cfg(target_os = "windows")]
fn current_clean_exe() -> Option<String> {
    std::env::current_exe()
        .ok()
        .map(|p| clean_unc_string(&p))
}

#[cfg(target_os = "windows")]
fn query_reg_default_value(key: &str) -> Option<String> {
    let out = silent_command("reg")
        .args(["query", key, "/ve"])
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let stdout = String::from_utf8_lossy(&out.stdout);
    for line in stdout.lines() {
        if let Some(idx) = line.find("REG_SZ") {
            let val = line[idx + "REG_SZ".len()..].trim();
            if !val.is_empty() {
                return Some(val.to_string());
            }
        }
    }
    None
}

#[cfg(target_os = "windows")]
fn extract_exe_from_command(cmd_val: &str) -> Option<String> {
    let trimmed = cmd_val.trim();
    if let Some(rest) = trimmed.strip_prefix('"') {
        return rest.split('"').next().map(|s| s.to_string());
    }
    trimmed.split_whitespace().next().map(|s| s.to_string())
}

#[cfg(target_os = "windows")]
fn run_reg(args: &[&str]) -> Result<(), String> {
    let out = silent_command("reg")
        .args(args)
        .output()
        .map_err(|e| format!("No se pudo ejecutar reg.exe: {e}"))?;
    if !out.status.success() {
        let stderr = String::from_utf8_lossy(&out.stderr);
        return Err(format!("Error modificando el registro de Windows: {}", stderr.trim()));
    }
    Ok(())
}

#[tauri::command]
pub fn get_windows_context_menu_status() -> Result<WindowsContextMenuStatus, String> {
    #[cfg(not(target_os = "windows"))]
    {
        return Ok(WindowsContextMenuStatus {
            supported: false,
            enabled: false,
            is_debug_build: cfg!(debug_assertions),
            current_exe: None,
            registered_exe: None,
            label: None,
        });
    }

    #[cfg(target_os = "windows")]
    {
        let current_exe = current_clean_exe();
        let file_cmd = query_reg_default_value(r"HKCU\Software\Classes\*\shell\ZynkIDE\command");
        let dir_cmd = query_reg_default_value(r"HKCU\Software\Classes\Directory\shell\ZynkIDE\command");
        let label = query_reg_default_value(r"HKCU\Software\Classes\Directory\shell\ZynkIDE");
        let registered_exe = dir_cmd
            .as_deref()
            .or(file_cmd.as_deref())
            .and_then(extract_exe_from_command);

        Ok(WindowsContextMenuStatus {
            supported: true,
            enabled: file_cmd.is_some() && dir_cmd.is_some(),
            is_debug_build: cfg!(debug_assertions),
            current_exe,
            registered_exe,
            label,
        })
    }
}

#[tauri::command]
pub fn set_windows_context_menu(
    enabled: bool,
    label: Option<String>,
) -> Result<WindowsContextMenuStatus, String> {
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (enabled, label);
        return get_windows_context_menu_status();
    }

    #[cfg(target_os = "windows")]
    {
        if enabled {
            let exe = current_clean_exe()
                .ok_or_else(|| "No se pudo resolver la ruta de zynkide.exe".to_string())?;
            let verb_label = label
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| "Abrir con ZynkIDE".to_string());
            let icon_val = format!("\"{exe}\",0");

            for &(key, arg_token) in SHELL_TARGETS {
                let cmd_key = format!("{key}\\command");
                let cmd_val = format!("\"{exe}\" \"{arg_token}\"");
                run_reg(&["add", key, "/ve", "/d", &verb_label, "/f"])?;
                run_reg(&["add", key, "/v", "Icon", "/d", &icon_val, "/f"])?;
                run_reg(&["add", &cmd_key, "/ve", "/d", &cmd_val, "/f"])?;
            }
        } else {
            for &(key, _) in SHELL_TARGETS {
                let _ = silent_command("reg").args(["delete", key, "/f"]).output();
            }
        }
        get_windows_context_menu_status()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn resolves_project_root_from_nested_file_with_marker() {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let root = std::env::temp_dir().join(format!("zynk_shell_test_{nanos}"));
        let nested = root.join("src").join("utils");
        std::fs::create_dir_all(&nested).unwrap();
        std::fs::write(root.join("package.json"), "{}").unwrap();
        let file = nested.join("main.ts");
        std::fs::write(&file, "export {};").unwrap();

        let target = resolve_launch_target_path(file.to_str().unwrap()).expect("should resolve");
        let expected_root = clean_unc_string(&std::fs::canonicalize(&root).unwrap());
        let expected_file = clean_unc_string(&std::fs::canonicalize(&file).unwrap());
        assert_eq!(target.workspace_root, expected_root);
        assert_eq!(target.file_path.as_deref(), Some(expected_file.as_str()));

        let dir_target =
            resolve_launch_target_path(root.to_str().unwrap()).expect("should resolve dir");
        assert_eq!(dir_target.workspace_root, expected_root);
        assert_eq!(dir_target.file_path, None);

        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn extracts_exe_from_quoted_command() {
        #[cfg(target_os = "windows")]
        assert_eq!(
            extract_exe_from_command(r#""C:\Program Files\ZynkIDE\zynkide.exe" "%1""#),
            Some(r#"C:\Program Files\ZynkIDE\zynkide.exe"#.to_string())
        );
    }
}
