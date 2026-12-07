use crate::cmd_util::silent_command;
use serde::Serialize;
use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Read, Write};
use std::path::Path;
use std::process::Stdio;
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct LspServerProbe {
    pub id: String,
    pub language: String,
    pub command: String,
    pub available: bool,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct LspSymbolInfo {
    pub name: String,
    pub kind: u64,
    pub line: u64,
}

fn check_binary_exists(bin: &str) -> bool {
    silent_command(bin)
        .arg("--version")
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .is_ok()
}

#[tauri::command]
pub fn lsp_detect_servers() -> Vec<LspServerProbe> {
    let candidates = [
        ("typescript", "TypeScript / JS", "typescript-language-server"),
        ("rust", "Rust", "rust-analyzer"),
        ("python", "Python", "pyright-langserver"),
        ("go", "Go", "gopls"),
        ("cpp", "C / C++ (clangd)", "clangd"),
        ("cmake", "CMake", "cmake-language-server"),
        ("kotlin", "Kotlin / Android", "kotlin-language-server"),
        ("java", "Java / Gradle", "jdtls"),
    ];
    candidates
        .iter()
        .map(|(id, language, cmd)| LspServerProbe {
            id: id.to_string(),
            language: language.to_string(),
            command: cmd.to_string(),
            available: check_binary_exists(cmd),
        })
        .collect()
}

fn encode_lsp_frame(msg: &Value) -> Vec<u8> {
    let body = msg.to_string();
    format!("Content-Length: {}\r\n\r\n{}", body.len(), body).into_bytes()
}

fn read_lsp_message(reader: &mut BufReader<std::process::ChildStdout>) -> Option<Value> {
    let mut content_length: usize = 0;
    loop {
        let mut line = String::new();
        if reader.read_line(&mut line).ok()? == 0 {
            return None;
        }
        let trimmed = line.trim();
        if trimmed.is_empty() {
            break;
        }
        if let Some(len_str) = trimmed.strip_prefix("Content-Length:") {
            content_length = len_str.trim().parse::<usize>().unwrap_or(0);
        }
    }
    if content_length == 0 {
        return None;
    }
    let mut buf = vec![0u8; content_length];
    reader.read_exact(&mut buf).ok()?;
    serde_json::from_slice(&buf).ok()
}

fn flatten_symbols(arr: &[Value], out: &mut Vec<LspSymbolInfo>) {
    for item in arr {
        if let Some(name) = item.get("name").and_then(|v| v.as_str()) {
            let kind = item.get("kind").and_then(|v| v.as_u64()).unwrap_or(12);
            let line = item
                .get("range")
                .or_else(|| item.get("location").and_then(|l| l.get("range")))
                .and_then(|r| r.get("start"))
                .and_then(|s| s.get("line"))
                .and_then(|l| l.as_u64())
                .map(|l| l + 1)
                .unwrap_or(1);
            out.push(LspSymbolInfo {
                name: name.to_string(),
                kind,
                line,
            });
            if let Some(children) = item.get("children").and_then(|c| c.as_array()) {
                flatten_symbols(children, out);
            }
        }
    }
}

#[tauri::command]
pub fn lsp_document_symbols(
    command: String,
    root_path: String,
    file_path: String,
    language_id: String,
    content: String,
) -> Result<Vec<LspSymbolInfo>, String> {
    if !matches!(
        command.as_str(),
        "rust-analyzer"
            | "pyright-langserver"
            | "typescript-language-server"
            | "gopls"
            | "clangd"
            | "cmake-language-server"
            | "kotlin-language-server"
            | "jdtls"
    ) {
        return Err("Servidor LSP no permitido".to_string());
    }

    let mut cmd = silent_command(&command);
    if matches!(
        command.as_str(),
        "pyright-langserver" | "typescript-language-server" | "cmake-language-server"
    ) {
        cmd.arg("--stdio");
    }

    let mut child = cmd
        .current_dir(Path::new(&root_path))
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| format!("No se pudo lanzar LSP '{}': {}", command, e))?;

    let mut stdin = child.stdin.take().ok_or("Missing LSP stdin")?;
    let stdout = child.stdout.take().ok_or("Missing LSP stdout")?;

    let (tx, rx) = mpsc::channel::<Value>();
    thread::spawn(move || {
        let mut reader = BufReader::new(stdout);
        while let Some(msg) = read_lsp_message(&mut reader) {
            if tx.send(msg).is_err() {
                break;
            }
        }
    });

    let root_uri = format!("file:///{}", root_path.replace('\\', "/").trim_start_matches('/'));
    let file_uri = format!("file:///{}", file_path.replace('\\', "/").trim_start_matches('/'));

    let init_req = json!({
        "jsonrpc": "2.0",
        "id": 1,
        "method": "initialize",
        "params": {
            "processId": std::process::id(),
            "rootUri": root_uri,
            "capabilities": {}
        }
    });
    let _ = stdin.write_all(&encode_lsp_frame(&init_req));
    let _ = stdin.flush();

    let deadline = std::time::Instant::now() + Duration::from_secs(7);
    let wait_id = |target: i64| -> Result<Value, String> {
        loop {
            let rem = deadline.saturating_duration_since(std::time::Instant::now());
            if rem.is_zero() {
                return Err("Timeout LSP".to_string());
            }
            let msg = rx.recv_timeout(rem).map_err(|_| "LSP cerrado".to_string())?;
            if msg.get("id").and_then(|v| v.as_i64()) == Some(target) {
                return Ok(msg.get("result").cloned().unwrap_or(Value::Null));
            }
        }
    };

    let _ = wait_id(1)?;
    let _ = stdin.write_all(&encode_lsp_frame(&json!({"jsonrpc": "2.0", "method": "initialized", "params": {}})));
    let _ = stdin.write_all(&encode_lsp_frame(&json!({
        "jsonrpc": "2.0",
        "method": "textDocument/didOpen",
        "params": {
            "textDocument": {
                "uri": file_uri,
                "languageId": language_id,
                "version": 1,
                "text": content
            }
        }
    })));
    let _ = stdin.write_all(&encode_lsp_frame(&json!({
        "jsonrpc": "2.0",
        "id": 2,
        "method": "textDocument/documentSymbol",
        "params": { "textDocument": { "uri": file_uri } }
    })));
    let _ = stdin.flush();

    let res = wait_id(2).unwrap_or(Value::Null);
    drop(stdin);
    let _ = child.kill();
    let _ = child.wait();

    let mut symbols = Vec::new();
    if let Some(arr) = res.as_array() {
        flatten_symbols(arr, &mut symbols);
    }
    Ok(symbols)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_extended_lsp_catalog() {
        let probes = lsp_detect_servers();
        let ids: Vec<&str> = probes.iter().map(|p| p.id.as_str()).collect();
        assert!(ids.contains(&"cpp"));
        assert!(ids.contains(&"cmake"));
        assert!(ids.contains(&"kotlin"));
        assert!(ids.contains(&"java"));
    }
}
