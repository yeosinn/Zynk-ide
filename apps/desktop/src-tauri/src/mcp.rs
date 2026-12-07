use crate::cmd_util::silent_command;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

#[derive(Debug, Deserialize, Clone)]
pub struct McpServerConfig {
    pub command: String,
    #[serde(default)]
    pub args: Vec<String>,
    #[serde(default)]
    pub env: HashMap<String, String>,
}

#[derive(Debug, Deserialize)]
struct McpRootConfig {
    #[serde(rename = "mcpServers", default)]
    mcp_servers: HashMap<String, McpServerConfig>,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct McpServerSummary {
    pub name: String,
    pub command: String,
    pub args: Vec<String>,
    pub source_file: String,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct McpToolInfo {
    pub name: String,
    pub description: Option<String>,
    pub input_schema: Option<Value>,
}

fn find_mcp_config_path(root: &Path) -> Option<PathBuf> {
    let candidates = [
        root.join(".zynk").join("mcp.json"),
        root.join(".mcp.json"),
    ];
    candidates.into_iter().find(|p| p.is_file())
}

fn load_mcp_servers_map(root: &Path) -> Result<(String, HashMap<String, McpServerConfig>), String> {
    let path = find_mcp_config_path(root)
        .ok_or_else(|| "No .zynk/mcp.json or .mcp.json found in workspace".to_string())?;
    let raw = fs::read_to_string(&path).map_err(|e| format!("Failed reading {}: {}", path.display(), e))?;
    let parsed: McpRootConfig =
        serde_json::from_str(&raw).map_err(|e| format!("Invalid MCP JSON in {}: {}", path.display(), e))?;
    let rel = path
        .strip_prefix(root)
        .map(|p| p.to_string_lossy().replace('\\', "/"))
        .unwrap_or_else(|_| path.to_string_lossy().to_string());
    Ok((rel, parsed.mcp_servers))
}

#[tauri::command]
pub fn mcp_list_servers(root_path: String) -> Result<Vec<McpServerSummary>, String> {
    let root = Path::new(&root_path);
    if !root.is_dir() {
        return Err("Workspace folder does not exist".to_string());
    }
    if find_mcp_config_path(root).is_none() {
        return Ok(Vec::new());
    }
    let (source_file, servers) = load_mcp_servers_map(root)?;
    let mut items: Vec<McpServerSummary> = servers
        .into_iter()
        .map(|(name, cfg)| McpServerSummary {
            name,
            command: cfg.command,
            args: cfg.args,
            source_file: source_file.clone(),
        })
        .collect();
    items.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(items)
}

fn send_stdio_rpc(
    cfg: &McpServerConfig,
    root: &Path,
    method: &str,
    params: Value,
) -> Result<Value, String> {
    if cfg.command.trim().is_empty() {
        return Err("MCP server command is empty".to_string());
    }

    let mut cmd = silent_command(&cfg.command);
    cmd.args(&cfg.args)
        .current_dir(root)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    for (k, v) in &cfg.env {
        cmd.env(k, v);
    }

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Could not start MCP server '{}': {}", cfg.command, e))?;

    let mut stdin = child
        .stdin
        .take()
        .ok_or_else(|| "MCP child missing stdin".to_string())?;
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "MCP child missing stdout".to_string())?;

    let (tx, rx) = mpsc::channel::<Value>();
    thread::spawn(move || {
        let reader = BufReader::new(stdout);
        for line in reader.lines().map_while(Result::ok) {
            let trimmed = line.trim();
            if trimmed.is_empty() || !trimmed.starts_with('{') {
                continue;
            }
            if let Ok(val) = serde_json::from_str::<Value>(trimmed) {
                if tx.send(val).is_err() {
                    break;
                }
            }
        }
    });

    let init_req = json!({
        "jsonrpc": "2.0",
        "id": 1,
        "method": "initialize",
        "params": {
            "protocolVersion": "2024-11-05",
            "capabilities": {},
            "clientInfo": { "name": "ZynkIDE", "version": "0.2.0" }
        }
    });
    let notify_init = json!({
        "jsonrpc": "2.0",
        "method": "notifications/initialized"
    });
    let action_req = json!({
        "jsonrpc": "2.0",
        "id": 2,
        "method": method,
        "params": params
    });

    let write_line = |stdin: &mut std::process::ChildStdin, val: &Value| -> Result<(), String> {
        let line = format!("{}\n", val);
        stdin
            .write_all(line.as_bytes())
            .and_then(|_| stdin.flush())
            .map_err(|e| format!("MCP stdin write failed: {}", e))
    };

    write_line(&mut stdin, &init_req)?;

    let wait_for_id = |target_id: i64| -> Result<Value, String> {
        let deadline = std::time::Instant::now() + Duration::from_secs(10);
        loop {
            let remaining = deadline.saturating_duration_since(std::time::Instant::now());
            if remaining.is_zero() {
                return Err(format!("MCP server timed out waiting for response id={}", target_id));
            }
            let msg = rx
                .recv_timeout(remaining)
                .map_err(|_| format!("MCP server closed or timed out on id={}", target_id))?;
            if msg.get("id").and_then(|v| v.as_i64()) == Some(target_id) {
                if let Some(err) = msg.get("error") {
                    return Err(format!("MCP error: {}", err));
                }
                return Ok(msg.get("result").cloned().unwrap_or(Value::Null));
            }
        }
    };

    let _init_res = wait_for_id(1)?;
    write_line(&mut stdin, &notify_init)?;
    write_line(&mut stdin, &action_req)?;
    let action_res = wait_for_id(2);

    drop(stdin);
    let _ = child.kill();
    let _ = child.wait();

    action_res
}

#[tauri::command]
pub fn mcp_list_tools(root_path: String, server_name: String) -> Result<Vec<McpToolInfo>, String> {
    let root = Path::new(&root_path);
    let (_, servers) = load_mcp_servers_map(root)?;
    let cfg = servers
        .get(&server_name)
        .ok_or_else(|| format!("MCP server '{}' not found", server_name))?;

    let result = send_stdio_rpc(cfg, root, "tools/list", json!({}))?;
    let tools = result
        .get("tools")
        .and_then(|t| t.as_array())
        .cloned()
        .unwrap_or_default();

    Ok(tools
        .into_iter()
        .filter_map(|item| {
            let name = item.get("name")?.as_str()?.to_string();
            Some(McpToolInfo {
                name,
                description: item.get("description").and_then(|d| d.as_str()).map(|s| s.to_string()),
                input_schema: item.get("inputSchema").cloned(),
            })
        })
        .collect())
}

#[tauri::command]
pub fn mcp_call_tool(
    root_path: String,
    server_name: String,
    tool_name: String,
    arguments_json: String,
) -> Result<String, String> {
    let root = Path::new(&root_path);
    let (_, servers) = load_mcp_servers_map(root)?;
    let cfg = servers
        .get(&server_name)
        .ok_or_else(|| format!("MCP server '{}' not found", server_name))?;

    let args: Value = if arguments_json.trim().is_empty() {
        json!({})
    } else {
        serde_json::from_str(&arguments_json)
            .map_err(|e| format!("Invalid JSON arguments for tool '{}': {}", tool_name, e))?
    };

    let result = send_stdio_rpc(
        cfg,
        root,
        "tools/call",
        json!({
            "name": tool_name,
            "arguments": args
        }),
    )?;

    serde_json::to_string_pretty(&result).map_err(|e| e.to_string())
}
