use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

pub fn workspace_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app_data_dir: {e}"))?
        .join("workspace");
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create workspace dir: {e}"))?;
    Ok(dir.join("workspace.json"))
}

#[tauri::command]
pub fn read_native_workspace(app: AppHandle) -> Result<Option<String>, String> {
    let file = workspace_file_path(&app)?;
    if !file.exists() {
        return Ok(None);
    }
    let content = fs::read_to_string(&file)
        .map_err(|e| format!("Failed to read native workspace: {e}"))?;
    Ok(Some(content))
}

#[tauri::command]
pub fn write_native_workspace(app: AppHandle, json: String) -> Result<(), String> {
    let file = workspace_file_path(&app)?;
    let tmp = file.with_extension("json.tmp");
    fs::write(&tmp, json.as_bytes())
        .map_err(|e| format!("Failed to write temp workspace: {e}"))?;
    fs::rename(&tmp, &file)
        .map_err(|e| format!("Failed to commit workspace file: {e}"))?;
    Ok(())
}
