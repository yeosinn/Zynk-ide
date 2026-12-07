use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::fs;
use std::path::{Component, Path, PathBuf};

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ZynkExtensionManifest {
    pub id: String,
    pub name: String,
    pub version: String,
    #[serde(default)]
    pub author: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub category: String,
    #[serde(default)]
    pub permissions: Vec<String>,
    #[serde(default)]
    pub main: Option<String>,
    #[serde(default)]
    pub contributes: Option<Value>,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct InstalledZynkExtension {
    pub manifest: ZynkExtensionManifest,
    pub install_dir: String,
    pub scope: String,
    pub main_code: Option<String>,
    pub files: HashMap<String, String>,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GlobalSkillEntry {
    pub name: String,
    pub path: String,
    pub source: String,
    pub preview: String,
}

fn home_dir() -> Option<PathBuf> {
    std::env::var_os("USERPROFILE")
        .or_else(|| std::env::var_os("HOME"))
        .map(PathBuf::from)
}

fn global_extensions_root() -> Result<PathBuf, String> {
    let home = home_dir().ok_or_else(|| "No se pudo localizar el directorio HOME".to_string())?;
    let dir = home.join(".zynkide").join("extensions");
    if !dir.exists() {
        fs::create_dir_all(&dir).map_err(|e| format!("Error creando {}: {}", dir.display(), e))?;
    }
    Ok(dir)
}

fn sanitize_slug(slug: &str) -> Result<String, String> {
    let clean: String = slug
        .trim()
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_' {
                c.to_ascii_lowercase()
            } else {
                '-'
            }
        })
        .collect();
    if clean.is_empty() || clean.starts_with('.') {
        return Err("ID de extensión inválido".to_string());
    }
    Ok(clean)
}

fn safe_rel_path(base: &Path, rel: &str) -> Result<PathBuf, String> {
    let rel_path = Path::new(rel);
    if rel_path.is_absolute() {
        return Err("Ruta relativa no puede ser absoluta".to_string());
    }
    for comp in rel_path.components() {
        if matches!(comp, Component::ParentDir | Component::RootDir | Component::Prefix(_)) {
            return Err("Ruta contiene segmentos inválidos".to_string());
        }
    }
    Ok(base.join(rel_path))
}

fn read_extension_dir(dir: &Path, scope: &str) -> Option<InstalledZynkExtension> {
    let manifest_path = dir.join("zynk-extension.json");
    if !manifest_path.is_file() {
        return None;
    }
    let raw_manifest = fs::read_to_string(&manifest_path).ok()?;
    let manifest: ZynkExtensionManifest = serde_json::from_str(&raw_manifest).ok()?;

    let mut files = HashMap::new();
    collect_ext_files(dir, dir, &mut files);

    let main_code = manifest
        .main
        .as_deref()
        .map(|m| m.trim_start_matches("./").replace('\\', "/"))
        .and_then(|norm| files.get(&norm).cloned());

    Some(InstalledZynkExtension {
        manifest,
        install_dir: dir.to_string_lossy().to_string(),
        scope: scope.to_string(),
        main_code,
        files,
    })
}

fn collect_ext_files(base: &Path, current: &Path, out: &mut HashMap<String, String>) {
    let Ok(entries) = fs::read_dir(current) else {
        return;
    };
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_dir() {
            if out.len() < 40 {
                collect_ext_files(base, &p, out);
            }
        } else if p.is_file() {
            if let Ok(meta) = fs::metadata(&p) {
                if meta.len() > 256 * 1024 {
                    continue;
                }
            }
            if let Ok(content) = fs::read_to_string(&p) {
                if let Ok(rel) = p.strip_prefix(base) {
                    out.insert(rel.to_string_lossy().replace('\\', "/"), content);
                }
            }
        }
    }
}

#[tauri::command]
pub fn ext_list_installed(workspace_root: Option<String>) -> Result<Vec<InstalledZynkExtension>, String> {
    let mut results = Vec::new();
    if let Ok(global_dir) = global_extensions_root() {
        if let Ok(entries) = fs::read_dir(global_dir) {
            for entry in entries.flatten() {
                let p = entry.path();
                if p.is_dir() {
                    if let Some(ext) = read_extension_dir(&p, "global") {
                        results.push(ext);
                    }
                }
            }
        }
    }

    if let Some(root) = workspace_root {
        let ws_ext = Path::new(&root).join(".zynk").join("extensions");
        if ws_ext.is_dir() {
            if let Ok(entries) = fs::read_dir(ws_ext) {
                for entry in entries.flatten() {
                    let p = entry.path();
                    if p.is_dir() {
                        if let Some(ext) = read_extension_dir(&p, "workspace") {
                            results.push(ext);
                        }
                    }
                }
            }
        }
    }

    results.sort_by(|a, b| a.manifest.name.cmp(&b.manifest.name));
    Ok(results)
}

#[tauri::command]
pub fn ext_install_package(
    slug: String,
    files: HashMap<String, String>,
) -> Result<InstalledZynkExtension, String> {
    let safe_id = sanitize_slug(&slug)?;
    let manifest_raw = files
        .get("zynk-extension.json")
        .ok_or_else(|| "El paquete descargado no incluye zynk-extension.json".to_string())?;
    serde_json::from_str::<ZynkExtensionManifest>(manifest_raw)
        .map_err(|e| format!("Manifiesto zynk-extension.json inválido: {}", e))?;

    let target_dir = global_extensions_root()?.join(&safe_id);
    if target_dir.exists() {
        fs::remove_dir_all(&target_dir).map_err(|e| e.to_string())?;
    }
    fs::create_dir_all(&target_dir).map_err(|e| e.to_string())?;

    for (rel, content) in &files {
        let dest = safe_rel_path(&target_dir, rel)?;
        if let Some(parent) = dest.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        fs::write(&dest, content).map_err(|e| e.to_string())?;
    }

    read_extension_dir(&target_dir, "global")
        .ok_or_else(|| "El paquete descargado no contiene un zynk-extension.json válido".to_string())
}

#[tauri::command]
pub fn ext_uninstall_package(slug: String) -> Result<(), String> {
    let safe_id = sanitize_slug(&slug)?;
    let target_dir = global_extensions_root()?.join(&safe_id);
    if target_dir.exists() {
        fs::remove_dir_all(&target_dir).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn ext_create_scaffold(
    ext_id: String,
    name: String,
    author: String,
    description: String,
    template_kind: String,
) -> Result<String, String> {
    let safe_id = sanitize_slug(&ext_id)?;
    let dir = global_extensions_root()?.join(&safe_id);
    if dir.exists() {
        return Err(format!("Ya existe una extensión con id '{}'", safe_id));
    }
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;

    let (manifest_json, extra_files): (String, Vec<(&str, String)>) = match template_kind.as_str() {
        "cmake-cpp" => (
            serde_json::to_string_pretty(&serde_json::json!({
                "id": safe_id,
                "name": name,
                "version": "1.0.0",
                "author": author,
                "description": description,
                "category": "commands",
                "permissions": ["workspace:read", "editor:write", "commands:register", "tasks:run", "toast"],
                "main": "./index.js"
            }))
            .unwrap(),
            vec![(
                "index.js",
                format!(
                    "// Pack CMake & C/C++: {}\nexport function activate(zynk) {{\n  zynk.commands.register({{\n    id: 'configure',\n    title: 'CMake: Configurar (cmake -S . -B build)',\n    run: () => zynk.tasks.run('cmake -S . -B build')\n  }});\n  zynk.commands.register({{\n    id: 'build',\n    title: 'CMake: Compilar (cmake --build build)',\n    run: () => zynk.tasks.run('cmake --build build')\n  }});\n  zynk.commands.register({{\n    id: 'test',\n    title: 'CMake: Ejecutar CTest',\n    run: () => zynk.tasks.run('ctest --test-dir build --output-on-failure')\n  }});\n  zynk.commands.register({{\n    id: 'insert-cmake',\n    title: 'CMake: Insertar CMakeLists.txt base',\n    run: () => {{\n      zynk.editor.insertAtCursor('cmake_minimum_required(VERSION 3.20)\\nproject(App LANGUAGES CXX)\\nset(CMAKE_CXX_STANDARD 20)\\nadd_executable(app src/main.cpp)\\n');\n      zynk.ui.showToast('success', 'CMakeLists.txt insertado');\n    }}\n  }});\n  zynk.statusBar.setBadge({{ label: 'CMake', commandId: 'build', tooltip: 'Compilar proyecto CMake' }});\n}}\n",
                    name
                ),
            )],
        ),
        "android-gradle" => (
            serde_json::to_string_pretty(&serde_json::json!({
                "id": safe_id,
                "name": name,
                "version": "1.0.0",
                "author": author,
                "description": description,
                "category": "commands",
                "permissions": ["workspace:read", "commands:register", "tasks:run", "toast"],
                "main": "./index.js"
            }))
            .unwrap(),
            vec![(
                "index.js",
                format!(
                    "// Pack Android Gradle & ADB: {}\nexport function activate(zynk) {{\n  const isWin = typeof navigator !== 'undefined' && /Win/i.test(navigator.userAgent);\n  const gradlew = isWin ? '.\\\\gradlew.bat' : './gradlew';\n  zynk.commands.register({{\n    id: 'assemble-debug',\n    title: 'Android: Compilar APK Debug (gradlew)',\n    run: () => zynk.tasks.run(gradlew + ' assembleDebug')\n  }});\n  zynk.commands.register({{\n    id: 'install-debug',\n    title: 'Android: Instalar APK en dispositivo (installDebug)',\n    run: () => zynk.tasks.run(gradlew + ' installDebug')\n  }});\n  zynk.commands.register({{\n    id: 'adb-devices',\n    title: 'Android ADB: Listar dispositivos conectados',\n    run: () => zynk.tasks.run('adb devices')\n  }});\n  zynk.commands.register({{\n    id: 'adb-logcat',\n    title: 'Android ADB: Últimos errores Logcat',\n    run: () => zynk.tasks.run('adb logcat -d -t 80 *:W')\n  }});\n  zynk.statusBar.setBadge({{ label: 'Android/ADB', commandId: 'assemble-debug', tooltip: 'Compilar APK Debug' }});\n}}\n",
                    name
                ),
            )],
        ),
        "skill-mcp" => (
            serde_json::to_string_pretty(&serde_json::json!({
                "id": safe_id,
                "name": name,
                "version": "1.0.0",
                "author": author,
                "description": description,
                "category": "skills",
                "permissions": ["toast"],
                "contributes": {
                    "skills": ["./SKILL.md"]
                }
            }))
            .unwrap(),
            vec![(
                "SKILL.md",
                format!(
                    "---\nname: {}\ndescription: {}\n---\n# {}\n\nInstrucciones para Zynk Agent:\n- Sigue estas reglas al revisar código en el proyecto.\n",
                    safe_id, description, name
                ),
            )],
        ),
        "theme-snippets" => (
            serde_json::to_string_pretty(&serde_json::json!({
                "id": safe_id,
                "name": name,
                "version": "1.0.0",
                "author": author,
                "description": description,
                "category": "themes",
                "permissions": ["toast"],
                "contributes": {
                    "themes": ["./theme.json"],
                    "snippets": ["./snippets.code-snippets"]
                }
            }))
            .unwrap(),
            vec![
                (
                    "theme.json",
                    serde_json::to_string_pretty(&serde_json::json!({
                        "name": name,
                        "type": "dark",
                        "colors": {
                            "editor.background": "#0B0E14",
                            "sideBar.background": "#0F131A",
                            "editor.foreground": "#E2E8F0",
                            "button.background": "#22C55E"
                        }
                    }))
                    .unwrap(),
                ),
                (
                    "snippets.code-snippets",
                    serde_json::to_string_pretty(&serde_json::json!({
                        "Zynk Custom Log": {
                            "scope": "typescript,javascript",
                            "prefix": "zext",
                            "body": ["console.log('[Ext]', $1);"],
                            "description": format!("Snippet generado por {}", name)
                        }
                    }))
                    .unwrap(),
                ),
            ],
        ),
        _ => (
            serde_json::to_string_pretty(&serde_json::json!({
                "id": safe_id,
                "name": name,
                "version": "1.0.0",
                "author": author,
                "description": description,
                "category": "commands",
                "permissions": ["editor:read", "editor:write", "commands:register", "toast", "workspace:read"],
                "main": "./index.js"
            }))
            .unwrap(),
            vec![(
                "index.js",
                format!(
                    "// Extensión ZynkIDE v2: {}\nexport function activate(zynk) {{\n  zynk.commands.register({{\n    id: '{}.format',\n    title: '{}: Insertar timestamp o limpiar espacios',\n    run: () => {{\n      const sel = zynk.editor.getSelection();\n      if (sel) {{\n        zynk.editor.replaceSelection(sel.trim());\n        zynk.ui.showToast('success', 'Selección limpia con {}');\n        return;\n      }}\n      const file = zynk.editor.getActiveFile();\n      if (!file) {{\n        zynk.ui.showToast('info', 'Abre un archivo primero');\n        return;\n      }}\n      zynk.editor.insertAtCursor('// [{}] ' + new Date().toISOString() + '\\n');\n      zynk.ui.showToast('success', 'Timestamp insertado en cursor');\n    }}\n  }});\n}}\n",
                    name, safe_id, name, name, name
                ),
            )],
        ),
    };

    fs::write(dir.join("zynk-extension.json"), manifest_json).map_err(|e| e.to_string())?;
    for (rel, body) in extra_files {
        fs::write(dir.join(rel), body).map_err(|e| e.to_string())?;
    }

    Ok(dir.to_string_lossy().to_string())
}

#[tauri::command]
pub fn ext_scan_global_antigravity() -> Result<Vec<GlobalSkillEntry>, String> {
    let mut found = Vec::new();
    let Some(home) = home_dir() else {
        return Ok(found);
    };

    let dirs = [
        (home.join(".gemini").join("antigravity").join("skills"), "~/.gemini/antigravity/skills"),
        (home.join(".agents").join("skills"), "~/.agents/skills"),
        (home.join(".zynk").join("skills"), "~/.zynk/skills"),
    ];

    for (base, source_label) in dirs {
        let Ok(entries) = fs::read_dir(&base) else {
            continue;
        };
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() {
                let skill_file = p.join("SKILL.md");
                if skill_file.is_file() {
                    if let Ok(content) = fs::read_to_string(&skill_file) {
                        let name = p
                            .file_name()
                            .and_then(|n| n.to_str())
                            .unwrap_or("skill")
                            .to_string();
                        found.push(GlobalSkillEntry {
                            name,
                            path: skill_file.to_string_lossy().to_string(),
                            source: source_label.to_string(),
                            preview: content.chars().take(260).collect(),
                        });
                    }
                }
            }
        }
    }

    found.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(found)
}
