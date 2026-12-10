mod mcp;

use mcp::{McpState, McpStatus};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::UNIX_EPOCH;
use tauri::{
    AppHandle, Emitter, LogicalPosition, Manager, State, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, WindowEvent,
};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FsEntry {
    pub name: String,
    pub path: String,
    pub rel_path: String,
    pub is_dir: bool,
    pub size_bytes: u64,
    pub modified_ms: u64,
    pub extension: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectOpenPayload {
    pub root_path: String,
    pub manifest_json: String,
    pub entries: Vec<FsEntry>,
}

fn collect_entries_recursive(root: &Path, dir: &Path, out: &mut Vec<FsEntry>) {
    let Ok(read_dir) = fs::read_dir(dir) else {
        return;
    };
    for entry in read_dir.flatten() {
        let p = entry.path();
        let name = p
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("")
            .to_string();
        if name.is_empty()
            || name == ".git"
            || name == "node_modules"
            || name == ".lunity-cache"
        {
            continue;
        }
        let Ok(meta) = entry.metadata() else {
            continue;
        };
        let is_dir = meta.is_dir();
        let rel_path = p
            .strip_prefix(root)
            .unwrap_or(&p)
            .to_string_lossy()
            .replace('\\', "/");
        let modified_ms = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);
        let extension = if is_dir {
            String::new()
        } else {
            p.extension()
                .and_then(|e| e.to_str())
                .unwrap_or("")
                .to_lowercase()
        };
        out.push(FsEntry {
            name,
            path: p.to_string_lossy().to_string(),
            rel_path,
            is_dir,
            size_bytes: if is_dir { 0 } else { meta.len() },
            modified_ms,
            extension,
        });
        if is_dir {
            collect_entries_recursive(root, &p, out);
        }
    }
}

fn safe_join(root: &str, rel_path: &str) -> Result<PathBuf, String> {
    let root_path = PathBuf::from(root);
    let clean_rel = rel_path.trim_start_matches('/').trim_start_matches('\\');
    if clean_rel.contains("..") {
        return Err("Invalid relative path containing '..'".to_string());
    }
    Ok(root_path.join(clean_rel))
}

#[tauri::command]
fn get_app_info() -> serde_json::Value {
    serde_json::json!({
        "name": "Lunity",
        "version": env!("CARGO_PKG_VERSION"),
        "engineTarget": "LuminaEngine v2.0+",
        "platform": std::env::consts::OS
    })
}

#[tauri::command]
fn pick_project_folder(title: Option<String>) -> Result<Option<String>, String> {
    let dialog_title = title.unwrap_or_else(|| "Select Lunity Project Folder".to_string());

    #[cfg(target_os = "windows")]
    {
        let script = format!(
            "Add-Type -AssemblyName System.Windows.Forms; \
             $d = New-Object System.Windows.Forms.FolderBrowserDialog; \
             $d.Description = '{}'; \
             if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {{ Write-Output $d.SelectedPath }}",
            dialog_title.replace('\'', "''")
        );
        let output = Command::new("powershell")
            .args(["-NoProfile", "-Command", &script])
            .output()
            .map_err(|e| format!("Failed to open folder dialog: {e}"))?;
        let selected = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if selected.is_empty() {
            Ok(None)
        } else {
            Ok(Some(selected))
        }
    }

    #[cfg(target_os = "macos")]
    {
        let script = format!(
            "POSIX path of (choose folder with prompt \"{}\")",
            dialog_title.replace('"', "\\\"")
        );
        let output = Command::new("osascript")
            .args(["-e", &script])
            .output()
            .map_err(|e| format!("Failed to open folder dialog: {e}"))?;
        if !output.status.success() {
            return Ok(None);
        }
        let selected = String::from_utf8_lossy(&output.stdout).trim().to_string();
        Ok(if selected.is_empty() { None } else { Some(selected) })
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let output = Command::new("zenity")
            .args(["--file-selection", "--directory", "--title", &dialog_title])
            .output()
            .map_err(|e| format!("Failed to open folder dialog: {e}"))?;
        if !output.status.success() {
            return Ok(None);
        }
        let selected = String::from_utf8_lossy(&output.stdout).trim().to_string();
        Ok(if selected.is_empty() { None } else { Some(selected) })
    }
}

#[tauri::command]
fn create_lunity_project(
    root_path: String,
    manifest_json: String,
    initial_files: Vec<(String, String)>,
) -> Result<ProjectOpenPayload, String> {
    let root = PathBuf::from(&root_path);
    fs::create_dir_all(&root).map_err(|e| format!("Failed to create project directory: {e}"))?;

    for folder in [
        "Assets",
        "Assets/Models",
        "Assets/Textures",
        "Assets/Shaders",
        "Scenes",
        "Prefabs",
        "Scripts",
        "Materials",
        "ProjectSettings",
    ] {
        fs::create_dir_all(root.join(folder))
            .map_err(|e| format!("Failed to create folder {folder}: {e}"))?;
    }

    fs::write(root.join("project.lunity.json"), &manifest_json)
        .map_err(|e| format!("Failed to write project manifest: {e}"))?;

    for (rel, content) in initial_files {
        let target = safe_join(&root_path, &rel)?;
        if let Some(parent) = target.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create parent folder for {rel}: {e}"))?;
        }
        fs::write(&target, content)
            .map_err(|e| format!("Failed to write file {rel}: {e}"))?;
    }

    let mut entries = Vec::new();
    collect_entries_recursive(&root, &root, &mut entries);
    entries.sort_by(|a, b| a.rel_path.cmp(&b.rel_path));

    Ok(ProjectOpenPayload {
        root_path,
        manifest_json,
        entries,
    })
}

#[tauri::command]
fn open_lunity_project(root_path: String) -> Result<ProjectOpenPayload, String> {
    let root = PathBuf::from(&root_path);
    let manifest_path = root.join("project.lunity.json");
    if !manifest_path.exists() {
        return Err(format!(
            "No project.lunity.json found in {}",
            root.to_string_lossy()
        ));
    }
    let manifest_json = fs::read_to_string(&manifest_path)
        .map_err(|e| format!("Failed to read project.lunity.json: {e}"))?;

    let mut entries = Vec::new();
    collect_entries_recursive(&root, &root, &mut entries);
    entries.sort_by(|a, b| a.rel_path.cmp(&b.rel_path));

    Ok(ProjectOpenPayload {
        root_path,
        manifest_json,
        entries,
    })
}

#[tauri::command]
fn read_project_tree(root_path: String) -> Result<Vec<FsEntry>, String> {
    let root = PathBuf::from(&root_path);
    if !root.exists() {
        return Err(format!("Project folder does not exist: {root_path}"));
    }
    let mut entries = Vec::new();
    collect_entries_recursive(&root, &root, &mut entries);
    entries.sort_by(|a, b| a.rel_path.cmp(&b.rel_path));
    Ok(entries)
}

#[tauri::command]
fn read_project_file(root_path: String, rel_path: String) -> Result<String, String> {
    let target = safe_join(&root_path, &rel_path)?;
    fs::read_to_string(&target).map_err(|e| format!("Failed to read {rel_path}: {e}"))
}

#[tauri::command]
fn write_project_file(
    root_path: String,
    rel_path: String,
    contents: String,
) -> Result<(), String> {
    let target = safe_join(&root_path, &rel_path)?;
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create directory for {rel_path}: {e}"))?;
    }
    fs::write(&target, contents).map_err(|e| format!("Failed to write {rel_path}: {e}"))
}

#[tauri::command]
fn delete_project_entry(root_path: String, rel_path: String) -> Result<(), String> {
    let target = safe_join(&root_path, &rel_path)?;
    if !target.exists() {
        return Ok(());
    }
    if target.is_dir() {
        fs::remove_dir_all(&target).map_err(|e| format!("Failed to delete folder {rel_path}: {e}"))
    } else {
        fs::remove_file(&target).map_err(|e| format!("Failed to delete file {rel_path}: {e}"))
    }
}

#[tauri::command]
fn rename_project_entry(
    root_path: String,
    from_rel_path: String,
    to_rel_path: String,
) -> Result<(), String> {
    let from = safe_join(&root_path, &from_rel_path)?;
    let to = safe_join(&root_path, &to_rel_path)?;
    if let Some(parent) = to.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create target parent: {e}"))?;
    }
    fs::rename(&from, &to)
        .map_err(|e| format!("Failed to rename {from_rel_path} -> {to_rel_path}: {e}"))
}

#[tauri::command]
fn launch_lubench(executable_path: String, asset_path: Option<String>) -> Result<(), String> {
    let exe = executable_path.trim();
    if exe.is_empty() {
        return Err("LuBench executable path is not configured in Settings".to_string());
    }
    let mut cmd = Command::new(exe);
    if let Some(asset) = asset_path {
        if !asset.trim().is_empty() {
            cmd.arg(asset);
        }
    }
    cmd.spawn()
        .map_err(|e| format!("Failed to launch LuBench ({exe}): {e}"))?;
    Ok(())
}

#[tauri::command]
fn mcp_start(port: Option<u16>, state: State<'_, McpState>) -> Result<McpStatus, String> {
    mcp::start_mcp_server(state.inner().clone(), port.unwrap_or(47831))
}

#[tauri::command]
fn mcp_stop(state: State<'_, McpState>) -> McpStatus {
    mcp::stop_mcp_server(state.inner())
}

#[tauri::command]
fn mcp_status(state: State<'_, McpState>) -> McpStatus {
    state.inner().status()
}

#[tauri::command]
fn mcp_sync_state(snapshot: serde_json::Value, state: State<'_, McpState>) -> Result<(), String> {
    if let Ok(mut guard) = state.scene_snapshot.lock() {
        *guard = snapshot;
    }
    Ok(())
}

#[tauri::command]
fn native_cursor_capture(
    window: WebviewWindow,
    hide_cursor: bool,
    center_x: Option<f64>,
    center_y: Option<f64>,
) -> Result<bool, String> {
    window
        .set_cursor_grab(true)
        .map_err(|e| format!("Failed to grab cursor natively: {e}"))?;
    if hide_cursor {
        let _ = window.set_cursor_visible(false);
    }
    if let (Some(cx), Some(cy)) = (center_x, center_y) {
        let _ = window.set_cursor_position(LogicalPosition::new(cx, cy));
    }
    Ok(true)
}

#[tauri::command]
fn native_cursor_release(window: WebviewWindow, show_cursor: bool) -> Result<(), String> {
    let _ = window.set_cursor_grab(false);
    let _ = window.set_cursor_visible(show_cursor);
    Ok(())
}

#[tauri::command]
fn native_cursor_warp(window: WebviewWindow, x: f64, y: f64) -> Result<(), String> {
    window
        .set_cursor_position(LogicalPosition::new(x, y))
        .map_err(|e| format!("Failed to warp cursor position: {e}"))?;
    Ok(())
}

#[tauri::command]
fn native_cursor_set_visible(window: WebviewWindow, visible: bool) -> Result<(), String> {
    window
        .set_cursor_visible(visible)
        .map_err(|e| format!("Failed to set cursor visibility: {e}"))?;
    Ok(())
}

#[tauri::command]
fn open_detached_panel_window(
    app: AppHandle,
    panel_id: String,
    title: String,
    x: Option<f64>,
    y: Option<f64>,
    width: Option<f64>,
    height: Option<f64>,
) -> Result<(), String> {
    let safe_id: String = panel_id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect();
    if safe_id.is_empty() {
        return Err("Invalid panel_id".to_string());
    }
    let label = format!("panel-{safe_id}");

    if let Some(existing) = app.get_webview_window(&label) {
        let _ = existing.show();
        let _ = existing.unminimize();
        let _ = existing.set_focus();
        return Ok(());
    }

    let url = WebviewUrl::App(format!("index.html?detachedPanel={safe_id}").into());
    let w = width.unwrap_or(720.0).clamp(320.0, 2200.0);
    let h = height.unwrap_or(520.0).clamp(240.0, 1400.0);

    let mut builder = WebviewWindowBuilder::new(&app, &label, url)
        .title(&title)
        .inner_size(w, h)
        .min_inner_size(320.0, 220.0)
        .resizable(true);

    if let (Some(px), Some(py)) = (x, y) {
        builder = builder.position(px, py);
    } else {
        builder = builder.center();
    }

    let win = builder
        .build()
        .map_err(|e| format!("Failed to create detached window for {safe_id}: {e}"))?;

    let app_handle = app.clone();
    let closed_panel_id = safe_id.clone();
    win.on_window_event(move |event| {
        if matches!(event, WindowEvent::Destroyed) {
            let _ = app_handle.emit("lunity:panel-window-closed", closed_panel_id.clone());
        }
    });

    Ok(())
}

#[tauri::command]
fn close_detached_panel_window(app: AppHandle, panel_id: String) -> Result<(), String> {
    let safe_id: String = panel_id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect();
    let label = format!("panel-{safe_id}");
    if let Some(existing) = app.get_webview_window(&label) {
        let _ = existing.close();
    }
    Ok(())
}

#[tauri::command]
fn focus_main_window(app: AppHandle) -> Result<(), String> {
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.unminimize();
        let _ = main_win.set_focus();
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(McpState::default())
        .invoke_handler(tauri::generate_handler![
            get_app_info,
            pick_project_folder,
            create_lunity_project,
            open_lunity_project,
            read_project_tree,
            read_project_file,
            write_project_file,
            delete_project_entry,
            rename_project_entry,
            launch_lubench,
            mcp_start,
            mcp_stop,
            mcp_status,
            mcp_sync_state,
            native_cursor_capture,
            native_cursor_release,
            native_cursor_warp,
            native_cursor_set_visible,
            open_detached_panel_window,
            close_detached_panel_window,
            focus_main_window
        ])
        .run(tauri::generate_context!())
        .expect("error while running Lunity Tauri application");
}

