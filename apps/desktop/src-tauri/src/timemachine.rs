use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct TimeMachineEntry {
    pub id: String,
    pub created_at_ms: u64,
    pub reason: String,
    pub size: usize,
}

#[derive(Debug, Serialize, Deserialize)]
struct SnapshotRecord {
    id: String,
    created_at_ms: u64,
    reason: String,
    content: String,
}

fn history_dir_for_file(root: &Path, file_path: &str) -> Result<PathBuf, String> {
    let norm_root = root.canonicalize().map_err(|e| e.to_string())?;
    let candidate = Path::new(file_path);
    let abs = if candidate.is_absolute() {
        candidate.to_path_buf()
    } else {
        norm_root.join(candidate)
    };
    let rel = abs
        .strip_prefix(&norm_root)
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_else(|_| file_path.to_string());

    // Deterministic sanitized folder key
    let key: String = rel
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
        .collect();

    Ok(norm_root.join(".zynk").join("history").join(key))
}

#[tauri::command]
pub fn tm_save_snapshot(
    root_path: String,
    file_path: String,
    content: String,
    reason: String,
) -> Result<(), String> {
    let root = Path::new(&root_path);
    if !root.is_dir() {
        return Ok(());
    }
    let dir = history_dir_for_file(root, &file_path)?;
    if !dir.exists() {
        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    }

    // Avoid duplicate consecutive snapshot if content matches latest
    if let Ok(mut files) = fs::read_dir(&dir).map(|r| {
        let mut v: Vec<_> = r.flatten().collect();
        v.sort_by_key(|e| e.file_name());
        v
    }) {
        if let Some(last) = files.pop() {
            if let Ok(raw) = fs::read_to_string(last.path()) {
                if let Ok(rec) = serde_json::from_str::<SnapshotRecord>(&raw) {
                    if rec.content == content {
                        return Ok(());
                    }
                }
            }
        }
    }

    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    let id = format!("{}", ts);
    let record = SnapshotRecord {
        id: id.clone(),
        created_at_ms: ts,
        reason,
        content,
    };

    let json = serde_json::to_string(&record).map_err(|e| e.to_string())?;
    fs::write(dir.join(format!("{}.json", id)), json).map_err(|e| e.to_string())?;

    // Prune older snapshots beyond 25
    if let Ok(entries) = fs::read_dir(&dir) {
        let mut list: Vec<_> = entries.flatten().collect();
        list.sort_by_key(|e| e.file_name());
        if list.len() > 25 {
            for old in &list[..list.len() - 25] {
                let _ = fs::remove_file(old.path());
            }
        }
    }

    Ok(())
}

#[tauri::command]
pub fn tm_list_snapshots(root_path: String, file_path: String) -> Result<Vec<TimeMachineEntry>, String> {
    let root = Path::new(&root_path);
    if !root.is_dir() {
        return Ok(Vec::new());
    }
    let dir = history_dir_for_file(root, &file_path)?;
    if !dir.is_dir() {
        return Ok(Vec::new());
    }

    let mut out = Vec::new();
    if let Ok(entries) = fs::read_dir(&dir) {
        for entry in entries.flatten() {
            if let Ok(raw) = fs::read_to_string(entry.path()) {
                if let Ok(rec) = serde_json::from_str::<SnapshotRecord>(&raw) {
                    out.push(TimeMachineEntry {
                        id: rec.id,
                        created_at_ms: rec.created_at_ms,
                        reason: rec.reason,
                        size: rec.content.len(),
                    });
                }
            }
        }
    }

    out.sort_by(|a, b| b.created_at_ms.cmp(&a.created_at_ms));
    Ok(out)
}

#[tauri::command]
pub fn tm_read_snapshot(
    root_path: String,
    file_path: String,
    snapshot_id: String,
) -> Result<String, String> {
    let root = Path::new(&root_path);
    let dir = history_dir_for_file(root, &file_path)?;
    let safe_id: String = snapshot_id.chars().filter(|c| c.is_ascii_digit()).collect();
    let target = dir.join(format!("{}.json", safe_id));
    let raw = fs::read_to_string(&target).map_err(|_| "Snapshot no encontrado".to_string())?;
    let rec: SnapshotRecord = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
    Ok(rec.content)
}
