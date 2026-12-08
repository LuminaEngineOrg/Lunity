use serde::{Deserialize, Serialize};
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use std::thread;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct McpStatus {
    pub running: bool,
    pub port: u16,
    pub endpoint: String,
    pub requests_handled: u64,
}

#[derive(Clone)]
pub struct McpState {
    pub running: Arc<AtomicBool>,
    pub port: Arc<Mutex<u16>>,
    pub requests_handled: Arc<Mutex<u64>>,
    pub scene_snapshot: Arc<Mutex<serde_json::Value>>,
}

impl Default for McpState {
    fn default() -> Self {
        Self {
            running: Arc::new(AtomicBool::new(false)),
            port: Arc::new(Mutex::new(47831)),
            requests_handled: Arc::new(Mutex::new(0)),
            scene_snapshot: Arc::new(Mutex::new(serde_json::json!({
                "project": null,
                "scene": "Main",
                "nodeCount": 0,
                "nodes": []
            }))),
        }
    }
}

impl McpState {
    pub fn status(&self) -> McpStatus {
        let port = *self.port.lock().unwrap_or_else(|e| e.into_inner());
        let reqs = *self.requests_handled.lock().unwrap_or_else(|e| e.into_inner());
        McpStatus {
            running: self.running.load(Ordering::SeqCst),
            port,
            endpoint: format!("http://127.0.0.1:{port}/mcp"),
            requests_handled: reqs,
        }
    }
}

fn handle_jsonrpc(req: &serde_json::Value, snapshot: &serde_json::Value) -> serde_json::Value {
    let id = req.get("id").cloned().unwrap_or(serde_json::Value::Null);
    let method = req.get("method").and_then(|m| m.as_str()).unwrap_or("");

    match method {
        "initialize" => serde_json::json!({
            "jsonrpc": "2.0",
            "id": id,
            "result": {
                "protocolVersion": "2024-11-05",
                "serverInfo": { "name": "lunity-mcp", "version": env!("CARGO_PKG_VERSION") },
                "capabilities": { "tools": {} }
            }
        }),
        "tools/list" => serde_json::json!({
            "jsonrpc": "2.0",
            "id": id,
            "result": {
                "tools": [
                    {
                        "name": "get_scene_info",
                        "description": "Inspect the active Lunity scene hierarchy, GameObjects, transforms, and components.",
                        "inputSchema": { "type": "object", "properties": {} }
                    },
                    {
                        "name": "get_project_health",
                        "description": "Get active project metadata, scene count, and LuminaEngine version.",
                        "inputSchema": { "type": "object", "properties": {} }
                    }
                ]
            }
        }),
        "tools/call" => {
            let name = req
                .pointer("/params/name")
                .and_then(|n| n.as_str())
                .unwrap_or("get_scene_info");
            let text = match name {
                "get_project_health" => serde_json::json!({
                    "ide": "Lunity",
                    "version": env!("CARGO_PKG_VERSION"),
                    "project": snapshot.get("project"),
                    "scene": snapshot.get("scene"),
                    "nodeCount": snapshot.get("nodeCount"),
                })
                .to_string(),
                _ => snapshot.to_string(),
            };
            serde_json::json!({
                "jsonrpc": "2.0",
                "id": id,
                "result": {
                    "content": [{ "type": "text", "text": text }]
                }
            })
        }
        _ => serde_json::json!({
            "jsonrpc": "2.0",
            "id": id,
            "error": { "code": -32601, "message": format!("Method not found: {method}") }
        }),
    }
}

fn handle_http_client(mut stream: TcpStream, state: &McpState) {
    let mut buf = [0u8; 16384];
    let Ok(n) = stream.read(&mut buf) else {
        return;
    };
    if n == 0 {
        return;
    }
    let raw = String::from_utf8_lossy(&buf[..n]);
    let body_str = raw.split("\r\n\r\n").nth(1).unwrap_or("").trim();

    if let Ok(mut cnt) = state.requests_handled.lock() {
        *cnt += 1;
    }

    let snapshot = state
        .scene_snapshot
        .lock()
        .map(|s| s.clone())
        .unwrap_or_else(|_| serde_json::json!({}));

    let resp_json = if body_str.is_empty() {
        serde_json::json!({
            "name": "Lunity MCP Server",
            "version": env!("CARGO_PKG_VERSION"),
            "status": "ok"
        })
    } else if let Ok(parsed) = serde_json::from_str::<serde_json::Value>(body_str) {
        handle_jsonrpc(&parsed, &snapshot)
    } else {
        serde_json::json!({ "error": "Invalid JSON body" })
    };

    let payload = resp_json.to_string();
    let response = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        payload.len(),
        payload
    );
    let _ = stream.write_all(response.as_bytes());
    let _ = stream.flush();
}

pub fn start_mcp_server(state: McpState, port: u16) -> Result<McpStatus, String> {
    if state.running.load(Ordering::SeqCst) {
        return Ok(state.status());
    }
    let listener = TcpListener::bind(("127.0.0.1", port))
        .map_err(|e| format!("Failed to bind Lunity MCP server on 127.0.0.1:{port}: {e}"))?;
    listener
        .set_nonblocking(true)
        .map_err(|e| format!("Failed to configure nonblocking listener: {e}"))?;

    if let Ok(mut p) = state.port.lock() {
        *p = port;
    }
    state.running.store(true, Ordering::SeqCst);

    let bg = state.clone();
    thread::spawn(move || {
        while bg.running.load(Ordering::SeqCst) {
            match listener.accept() {
                Ok((stream, _)) => handle_http_client(stream, &bg),
                Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    thread::sleep(std::time::Duration::from_millis(40));
                }
                Err(_) => break,
            }
        }
    });

    Ok(state.status())
}

pub fn stop_mcp_server(state: &McpState) -> McpStatus {
    state.running.store(false, Ordering::SeqCst);
    state.status()
}
