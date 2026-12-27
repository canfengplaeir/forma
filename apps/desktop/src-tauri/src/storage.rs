use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use tauri::{AppHandle, Manager};

static WORKSPACE_IO_LOCK: OnceLock<Mutex<()>> = OnceLock::new();
static TMP_SEQ: AtomicU64 = AtomicU64::new(1);

fn io_lock() -> &'static Mutex<()> {
    WORKSPACE_IO_LOCK.get_or_init(|| Mutex::new(()))
}

/// Blocks briefly until any in-flight native workspace write completes.
/// Used during clean desktop tray quit so we never terminate mid-rename.
#[cfg(desktop)]
pub fn wait_for_pending_writes() {
    let _guard = io_lock().lock().unwrap_or_else(|e| e.into_inner());
}

pub fn workspace_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app_data_dir: {e}"))?
        .join("workspace");
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create workspace dir: {e}"))?;
    Ok(dir.join("workspace.json"))
}

fn is_retryable_windows_rename_err(err: &io::Error) -> bool {
    if err.kind() == io::ErrorKind::PermissionDenied {
        return true;
    }
    matches!(err.raw_os_error(), Some(5 | 32 | 33))
}

pub fn atomic_write_bytes(target: &Path, bytes: &[u8]) -> Result<(), String> {
    let parent = target
        .parent()
        .ok_or_else(|| format!("Target path has no parent directory: {}", target.display()))?;
    fs::create_dir_all(parent).map_err(|e| format!("Failed to create parent dir: {e}"))?;

    let stem = target
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("file");
    let seq = TMP_SEQ.fetch_add(1, Ordering::Relaxed);
    let tmp = parent.join(format!(".{stem}.{}.{seq}.tmp", std::process::id()));

    if let Err(e) = fs::write(&tmp, bytes) {
        let _ = fs::remove_file(&tmp);
        return Err(format!("Failed to write temp file: {e}"));
    }

    let mut last_err: Option<io::Error> = None;
    for attempt in 0..6u32 {
        match fs::rename(&tmp, target) {
            Ok(()) => return Ok(()),
            Err(e) if is_retryable_windows_rename_err(&e) && attempt < 5 => {
                last_err = Some(e);
                std::thread::sleep(Duration::from_millis(20 * u64::from(attempt + 1)));
            }
            Err(e) => {
                last_err = Some(e);
                break;
            }
        }
    }

    let _ = fs::remove_file(&tmp);
    Err(format!(
        "Failed to commit file {}: {}",
        target.display(),
        last_err
            .map(|e| e.to_string())
            .unwrap_or_else(|| "unknown error".to_string())
    ))
}

#[tauri::command]
pub async fn read_native_workspace(app: AppHandle) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = io_lock().lock().unwrap_or_else(|e| e.into_inner());
        let file = workspace_file_path(&app)?;
        if !file.exists() {
            return Ok(None);
        }
        let content = fs::read_to_string(&file)
            .map_err(|e| format!("Failed to read native workspace: {e}"))?;
        Ok(Some(content))
    })
    .await
    .map_err(|e| format!("Workspace read task failed: {e}"))?
}

#[tauri::command]
pub async fn write_native_workspace(app: AppHandle, json: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = io_lock().lock().unwrap_or_else(|e| e.into_inner());
        let file = workspace_file_path(&app)?;
        atomic_write_bytes(&file, json.as_bytes())
    })
    .await
    .map_err(|e| format!("Workspace write task failed: {e}"))?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn atomic_write_replaces_existing_without_leaving_tmp() {
        let dir = std::env::temp_dir().join(format!(
            "forma-storage-test-{}-{}",
            std::process::id(),
            TMP_SEQ.fetch_add(1, Ordering::Relaxed)
        ));
        let target = dir.join("workspace.json");
        atomic_write_bytes(&target, br#"{"v":1}"#).expect("initial write");
        atomic_write_bytes(&target, br#"{"v":2}"#).expect("overwrite write");

        assert_eq!(fs::read_to_string(&target).unwrap(), r#"{"v":2}"#);
        let leftovers: Vec<_> = fs::read_dir(&dir)
            .unwrap()
            .flatten()
            .filter(|e| e.file_name().to_string_lossy().ends_with(".tmp"))
            .collect();
        assert!(leftovers.is_empty(), "temp files left behind: {leftovers:?}");
        let _ = fs::remove_dir_all(&dir);
    }
}
