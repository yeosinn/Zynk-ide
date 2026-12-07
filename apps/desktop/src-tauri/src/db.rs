use rusqlite::{params, Connection};
use serde::Serialize;
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Manager};

pub struct DbState(pub Mutex<Connection>);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalDbSnapshot {
    pub display_name: String,
    pub xp: i64,
    pub current_streak: i64,
    pub last_activity_date: Option<String>,
    pub server_url: String,
    pub auth_token: Option<String>,
    pub user_json: Option<String>,
    pub completed_mission_ids: Vec<String>,
    pub mission_drafts: HashMap<String, String>,
    pub mission_notes: HashMap<String, String>,
    pub settings: HashMap<String, String>,
}

fn db_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("No se pudo resolver app_data_dir: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("No se pudo crear directorio de datos: {e}"))?;
    Ok(dir.join("zynkide.db"))
}

pub fn init_database(app: &AppHandle) -> Result<Connection, String> {
    let path = db_file_path(app)?;
    let conn = Connection::open(path).map_err(|e| format!("Error abriendo SQLite: {e}"))?;

    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS user_local_state (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            display_name TEXT NOT NULL DEFAULT 'Developer',
            xp INTEGER NOT NULL DEFAULT 0,
            current_streak INTEGER NOT NULL DEFAULT 0,
            last_activity_date TEXT,
            server_url TEXT NOT NULL DEFAULT 'https://apide.zynkapp.es',
            auth_token TEXT,
            user_json TEXT
        );

        INSERT OR IGNORE INTO user_local_state (id) VALUES (1);

        CREATE TABLE IF NOT EXISTS mission_progress (
            mission_id TEXT PRIMARY KEY,
            track_id TEXT NOT NULL,
            status TEXT NOT NULL,
            best_code TEXT NOT NULL,
            attempts INTEGER NOT NULL DEFAULT 0,
            completed_at TEXT
        );

        CREATE TABLE IF NOT EXISTS mission_notes (
            mission_id TEXT PRIMARY KEY,
            content TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS ssh_profiles (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            host TEXT NOT NULL,
            port INTEGER NOT NULL DEFAULT 22,
            username TEXT NOT NULL,
            auth_method TEXT NOT NULL DEFAULT 'key',
            private_key_path TEXT NOT NULL DEFAULT '',
            password TEXT NOT NULL DEFAULT '',
            remote_folder TEXT NOT NULL DEFAULT '~'
        );
        ",
    )
    .map_err(|e| format!("Error migrando SQLite: {e}"))?;

    Ok(conn)
}

#[tauri::command]
pub fn db_load_snapshot(state: tauri::State<DbState>) -> Result<LocalDbSnapshot, String> {
    let conn = state.0.lock().map_err(|_| "Lock SQLite corrupto".to_string())?;

    let (display_name, xp, current_streak, last_activity_date, server_url, auth_token, user_json) =
        conn.query_row(
            "SELECT display_name, xp, current_streak, last_activity_date, server_url, auth_token, user_json FROM user_local_state WHERE id = 1",
            [],
            |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, i64>(1)?,
                    row.get::<_, i64>(2)?,
                    row.get::<_, Option<String>>(3)?,
                    row.get::<_, String>(4)?,
                    row.get::<_, Option<String>>(5)?,
                    row.get::<_, Option<String>>(6)?,
                ))
            },
        )
        .map_err(|e| format!("Error leyendo estado local: {e}"))?;

    let mut completed_mission_ids = Vec::new();
    let mut mission_drafts = HashMap::new();
    {
        let mut stmt = conn
            .prepare("SELECT mission_id, status, best_code FROM mission_progress")
            .map_err(|e| format!("Error consultando misiones: {e}"))?;
        let rows = stmt
            .query_map([], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                ))
            })
            .map_err(|e| format!("Error leyendo misiones: {e}"))?;

        for item in rows.flatten() {
            if item.1 == "completed" {
                completed_mission_ids.push(item.0.clone());
            }
            mission_drafts.insert(item.0, item.2);
        }
    }

    let mut mission_notes = HashMap::new();
    {
        let mut stmt = conn
            .prepare("SELECT mission_id, content FROM mission_notes")
            .map_err(|e| format!("Error consultando notas: {e}"))?;
        let rows = stmt
            .query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))
            .map_err(|e| format!("Error leyendo notas: {e}"))?;

        for item in rows.flatten() {
            mission_notes.insert(item.0, item.1);
        }
    }

    let mut settings = HashMap::new();
    {
        let mut stmt = conn
            .prepare("SELECT key, value FROM settings")
            .map_err(|e| format!("Error consultando settings: {e}"))?;
        let rows = stmt
            .query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))
            .map_err(|e| format!("Error leyendo settings: {e}"))?;

        for item in rows.flatten() {
            settings.insert(item.0, item.1);
        }
    }

    Ok(LocalDbSnapshot {
        display_name,
        xp,
        current_streak,
        last_activity_date,
        server_url,
        auth_token,
        user_json,
        completed_mission_ids,
        mission_drafts,
        mission_notes,
        settings,
    })
}

#[tauri::command]
pub fn db_save_mission_progress(
    state: tauri::State<DbState>,
    mission_id: String,
    track_id: String,
    completed: bool,
    code: String,
) -> Result<(i64, i64), String> {
    let conn = state.0.lock().map_err(|_| "Lock SQLite corrupto".to_string())?;

    let prev_status: Option<String> = conn
        .query_row(
            "SELECT status FROM mission_progress WHERE mission_id = ?1",
            params![mission_id],
            |row| row.get(0),
        )
        .ok();

    let next_status = if completed || prev_status.as_deref() == Some("completed") {
        "completed"
    } else {
        "in_progress"
    };

    conn.execute(
        "
        INSERT INTO mission_progress (mission_id, track_id, status, best_code, attempts, completed_at)
        VALUES (?1, ?2, ?3, ?4, 1, CASE WHEN ?3 = 'completed' THEN datetime('now') ELSE NULL END)
        ON CONFLICT(mission_id) DO UPDATE SET
            status = CASE WHEN mission_progress.status = 'completed' THEN 'completed' ELSE excluded.status END,
            best_code = excluded.best_code,
            attempts = mission_progress.attempts + 1,
            completed_at = COALESCE(mission_progress.completed_at, excluded.completed_at)
        ",
        params![mission_id, track_id, next_status, code],
    )
    .map_err(|e| format!("Error guardando progreso: {e}"))?;

    // Award XP once on first completion and update daily streak using SQLite date comparisons
    if completed && prev_status.as_deref() != Some("completed") {
        conn.execute(
            "
            UPDATE user_local_state
            SET
                xp = xp + 100,
                current_streak = CASE
                    WHEN last_activity_date = date('now') THEN current_streak
                    WHEN last_activity_date = date('now', '-1 day') THEN current_streak + 1
                    ELSE 1
                END,
                last_activity_date = date('now')
            WHERE id = 1
            ",
            [],
        )
        .map_err(|e| format!("Error actualizando XP/racha: {e}"))?;
    }

    let (xp, streak): (i64, i64) = conn
        .query_row(
            "SELECT xp, current_streak FROM user_local_state WHERE id = 1",
            [],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .map_err(|e| format!("Error leyendo XP: {e}"))?;

    Ok((xp, streak))
}

#[tauri::command]
pub fn db_save_mission_note(
    state: tauri::State<DbState>,
    mission_id: String,
    content: String,
) -> Result<(), String> {
    let conn = state.0.lock().map_err(|_| "Lock SQLite corrupto".to_string())?;
    conn.execute(
        "
        INSERT INTO mission_notes (mission_id, content, updated_at)
        VALUES (?1, ?2, datetime('now'))
        ON CONFLICT(mission_id) DO UPDATE SET
            content = excluded.content,
            updated_at = excluded.updated_at
        ",
        params![mission_id, content],
    )
    .map_err(|e| format!("Error guardando nota: {e}"))?;
    Ok(())
}

#[tauri::command]
pub fn db_save_setting(
    state: tauri::State<DbState>,
    key: String,
    value: String,
) -> Result<(), String> {
    let conn = state.0.lock().map_err(|_| "Lock SQLite corrupto".to_string())?;
    conn.execute(
        "
        INSERT INTO settings (key, value) VALUES (?1, ?2)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
        ",
        params![key, value],
    )
    .map_err(|e| format!("Error guardando configuración: {e}"))?;
    Ok(())
}

#[tauri::command]
pub fn db_save_auth(
    state: tauri::State<DbState>,
    server_url: String,
    auth_token: Option<String>,
    user_json: Option<String>,
) -> Result<(), String> {
    let conn = state.0.lock().map_err(|_| "Lock SQLite corrupto".to_string())?;
    conn.execute(
        "UPDATE user_local_state SET server_url = ?1, auth_token = ?2, user_json = ?3 WHERE id = 1",
        params![server_url, auth_token, user_json],
    )
    .map_err(|e| format!("Error guardando sesión: {e}"))?;
    Ok(())
}

#[derive(Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SshProfileRow {
    pub id: String,
    pub name: String,
    pub host: String,
    pub port: i64,
    pub username: String,
    pub auth_method: String,
    pub private_key_path: String,
    pub password: String,
    pub remote_folder: String,
}

#[tauri::command]
pub fn db_list_ssh_profiles(state: tauri::State<DbState>) -> Result<Vec<SshProfileRow>, String> {
    let conn = state.0.lock().map_err(|_| "Lock SQLite corrupto".to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, name, host, port, username, auth_method, private_key_path, password, remote_folder FROM ssh_profiles ORDER BY name ASC")
        .map_err(|e| format!("Error consultando perfiles SSH: {e}"))?;
    let rows = stmt
        .query_map([], |row| {
            Ok(SshProfileRow {
                id: row.get(0)?,
                name: row.get(1)?,
                host: row.get(2)?,
                port: row.get(3)?,
                username: row.get(4)?,
                auth_method: row.get(5)?,
                private_key_path: row.get(6)?,
                password: row.get(7)?,
                remote_folder: row.get(8)?,
            })
        })
        .map_err(|e| format!("Error leyendo perfiles SSH: {e}"))?;

    Ok(rows.flatten().collect())
}

#[tauri::command]
pub fn db_save_ssh_profile(
    state: tauri::State<DbState>,
    profile: SshProfileRow,
) -> Result<(), String> {
    let conn = state.0.lock().map_err(|_| "Lock SQLite corrupto".to_string())?;
    conn.execute(
        "
        INSERT INTO ssh_profiles (id, name, host, port, username, auth_method, private_key_path, password, remote_folder)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
        ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            host = excluded.host,
            port = excluded.port,
            username = excluded.username,
            auth_method = excluded.auth_method,
            private_key_path = excluded.private_key_path,
            password = excluded.password,
            remote_folder = excluded.remote_folder
        ",
        params![
            profile.id,
            profile.name,
            profile.host,
            profile.port,
            profile.username,
            profile.auth_method,
            profile.private_key_path,
            profile.password,
            profile.remote_folder
        ],
    )
    .map_err(|e| format!("Error guardando perfil SSH: {e}"))?;
    Ok(())
}

#[tauri::command]
pub fn db_delete_ssh_profile(state: tauri::State<DbState>, id: String) -> Result<(), String> {
    let conn = state.0.lock().map_err(|_| "Lock SQLite corrupto".to_string())?;
    conn.execute("DELETE FROM ssh_profiles WHERE id = ?1", params![id])
        .map_err(|e| format!("Error eliminando perfil SSH: {e}"))?;
    Ok(())
}
