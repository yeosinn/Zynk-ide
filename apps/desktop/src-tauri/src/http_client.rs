use crate::cmd_util::silent_command;
use serde::Serialize;
use std::collections::HashMap;
use std::time::Instant;

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct HttpClientResponse {
    pub status: u16,
    pub duration_ms: u128,
    pub headers_raw: String,
    pub body: String,
}

#[tauri::command]
pub fn http_send_request(
    method: String,
    url: String,
    headers_json: String,
    body: String,
) -> Result<HttpClientResponse, String> {
    let clean_url = url.trim();
    if !(clean_url.starts_with("http://") || clean_url.starts_with("https://")) {
        return Err("Solo se permiten URLs http:// o https://".to_string());
    }
    let clean_method = method.trim().to_uppercase();
    if !matches!(
        clean_method.as_str(),
        "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS"
    ) {
        return Err("Método HTTP no soportado".to_string());
    }

    let started = Instant::now();
    let mut cmd = silent_command("curl");
    cmd.args([
        "-sS",
        "-i",
        "--max-time",
        "15",
        "-X",
        &clean_method,
        clean_url,
    ]);

    if let Ok(map) = serde_json::from_str::<HashMap<String, String>>(&headers_json) {
        for (k, v) in map {
            cmd.args(["-H", &format!("{}: {}", k, v)]);
        }
    }

    if !body.trim().is_empty() && clean_method != "GET" && clean_method != "HEAD" {
        cmd.args(["-d", &body]);
    }

    let output = cmd
        .output()
        .map_err(|e| format!("No se pudo ejecutar curl para petición HTTP: {}", e))?;

    let duration_ms = started.elapsed().as_millis();
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
    }

    let raw = String::from_utf8_lossy(&output.stdout).to_string();
    let separator = if raw.contains("\r\n\r\n") { "\r\n\r\n" } else { "\n\n" };
    let parts: Vec<&str> = raw.splitn(2, separator).collect();
    let headers_raw = parts.first().copied().unwrap_or("").to_string();
    let resp_body = parts.get(1).copied().unwrap_or("").to_string();

    let status = headers_raw
        .lines()
        .next()
        .and_then(|l| l.split_whitespace().nth(1))
        .and_then(|n| n.parse::<u16>().ok())
        .unwrap_or(200);

    Ok(HttpClientResponse {
        status,
        duration_ms,
        headers_raw,
        body: resp_body,
    })
}
