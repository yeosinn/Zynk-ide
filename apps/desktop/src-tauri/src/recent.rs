use crate::db::DbState;
use rusqlite::{params, Connection};
use serde::Serialize;
use tauri::State;

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct RecentWorkspaceEntry {
    pub path: String,
    pub name: String,
    pub last_opened_at: String,
}

fn ensure_recent_table(conn: &Connection) -> Result<(), String> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS recent_workspaces (
            path TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            last_opened_at TEXT NOT NULL
        );",
    )
    .map_err(|e| format!("Failed creating recent_workspaces table: {}", e))
}

#[tauri::command]
pub fn db_record_recent_workspace(
    state: State<'_, DbState>,
    path: String,
    name: String,
) -> Result<(), String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Ok(());
    }
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    ensure_recent_table(&conn)?;

    conn.execute(
        "INSERT INTO recent_workspaces (path, name, last_opened_at)
         VALUES (?1, ?2, datetime('now'))
         ON CONFLICT(path) DO UPDATE SET
           name = excluded.name,
           last_opened_at = datetime('now')",
        params![trimmed, name.trim()],
    )
    .map_err(|e| e.to_string())?;

    conn.execute(
        "DELETE FROM recent_workspaces
         WHERE path NOT IN (
           SELECT path FROM recent_workspaces ORDER BY last_opened_at DESC LIMIT 12
         )",
        [],
    )
    .map_err(|e| e.to_string())?;

    Ok(())
}

#[tauri::command]
pub fn db_list_recent_workspaces(
    state: State<'_, DbState>,
) -> Result<Vec<RecentWorkspaceEntry>, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    ensure_recent_table(&conn)?;

    let mut stmt = conn
        .prepare(
            "SELECT path, name, last_opened_at
             FROM recent_workspaces
             ORDER BY last_opened_at DESC
             LIMIT 10",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |row| {
            Ok(RecentWorkspaceEntry {
                path: row.get(0)?,
                name: row.get(1)?,
                last_opened_at: row.get(2)?,
            })
        })
        .map_err(|e| e.to_string())?;

    Ok(rows.filter_map(Result::ok).collect())
}

#[tauri::command]
pub fn db_remove_recent_workspace(
    state: State<'_, DbState>,
    path: String,
) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    ensure_recent_table(&conn)?;
    conn.execute("DELETE FROM recent_workspaces WHERE path = ?1", params![path])
        .map_err(|e| e.to_string())?;
    Ok(())
}
