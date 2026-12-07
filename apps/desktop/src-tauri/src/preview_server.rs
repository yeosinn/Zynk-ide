use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::thread;
use tauri::State;
use tiny_http::{Header, Response, Server};

pub struct PreviewServerHandle {
    pub port: u16,
    pub root_dir: Arc<Mutex<PathBuf>>,
}

pub struct PreviewServerState(pub Mutex<Option<PreviewServerHandle>>);

fn content_type_for(path: &Path) -> &'static str {
    let ext = path
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();

    match ext.as_str() {
        "html" | "htm" => "text/html; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "js" | "mjs" | "cjs" => "application/javascript; charset=utf-8",
        "json" => "application/json; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "ico" => "image/x-icon",
        "woff" => "font/woff",
        "woff2" => "font/woff2",
        "ttf" => "font/ttf",
        "wasm" => "application/wasm",
        "md" | "txt" | "xml" => "text/plain; charset=utf-8",
        _ => "application/octet-stream",
    }
}

fn clean_unc(p: &Path) -> PathBuf {
    let raw = p.to_string_lossy().to_string();
    PathBuf::from(raw.strip_prefix(r"\\?\").unwrap_or(&raw))
}

#[tauri::command]
pub fn preview_start_server(
    state: State<'_, PreviewServerState>,
    root_path: String,
) -> Result<String, String> {
    let clean = root_path.trim().strip_prefix(r"\\?\").unwrap_or(root_path.trim());
    let canon = fs::canonicalize(clean)
        .map(|p| clean_unc(&p))
        .map_err(|e| format!("Carpeta de preview inválida: {e}"))?;

    let mut guard = state.0.lock().map_err(|_| "Lock de preview corrupto".to_string())?;
    if let Some(ref handle) = *guard {
        if let Ok(mut root_lock) = handle.root_dir.lock() {
            *root_lock = canon;
        }
        return Ok(format!("http://127.0.0.1:{}", handle.port));
    }

    let server = Server::http("127.0.0.1:0")
        .map_err(|e| format!("No se pudo abrir servidor HTTP local: {e}"))?;
    let port = server
        .server_addr()
        .to_ip()
        .map(|addr| addr.port())
        .ok_or_else(|| "Puerto de preview no disponible".to_string())?;

    let root_dir = Arc::new(Mutex::new(canon));
    let worker_root = Arc::clone(&root_dir);

    thread::spawn(move || {
        for request in server.incoming_requests() {
            let raw_url = request.url().split('?').next().unwrap_or("/");
            let decoded_rel = raw_url.trim_start_matches('/');
            let base = worker_root
                .lock()
                .map(|g| g.clone())
                .unwrap_or_else(|_| PathBuf::from("."));

            let candidate = if decoded_rel.is_empty() {
                base.join("index.html")
            } else {
                base.join(decoded_rel)
            };

            let target = if candidate.is_dir() {
                candidate.join("index.html")
            } else {
                candidate
            };

            let canon_base = fs::canonicalize(&base).unwrap_or(base.clone());
            let resolved = fs::canonicalize(&target);

            match resolved {
                Ok(file_path) if file_path.starts_with(&canon_base) && file_path.is_file() => {
                    match fs::read(&file_path) {
                        Ok(bytes) => {
                            let ctype = content_type_for(&file_path);
                            let mut resp = Response::from_data(bytes);
                            if let Ok(h) = Header::from_bytes("Content-Type", ctype) {
                                resp.add_header(h);
                            }
                            if let Ok(h) = Header::from_bytes("Cache-Control", "no-store") {
                                resp.add_header(h);
                            }
                            if let Ok(h) = Header::from_bytes("Access-Control-Allow-Origin", "*") {
                                resp.add_header(h);
                            }
                            let _ = request.respond(resp);
                        }
                        Err(_) => {
                            let _ = request.respond(
                                Response::from_string("Error leyendo archivo").with_status_code(500),
                            );
                        }
                    }
                }
                _ => {
                    let _ = request.respond(
                        Response::from_string("404 - Archivo no encontrado en el workspace")
                            .with_status_code(404),
                    );
                }
            }
        }
    });

    *guard = Some(PreviewServerHandle { port, root_dir });
    Ok(format!("http://127.0.0.1:{port}"))
}
