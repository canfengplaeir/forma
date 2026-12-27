use crate::storage::atomic_write_bytes;
use serde::Serialize;
use serde_json::{json, Map, Value};
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::time::UNIX_EPOCH;

const IGNORED_DIRS: &[&str] = &[".git", ".obsidian", ".trash", "node_modules", "dist"];
const MAX_SCAN_FILES: usize = 200;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultInspectResult {
    pub ok: bool,
    pub markdown_count: usize,
    pub message: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultSyncOutput {
    pub merged: Value,
    pub pulled_count: usize,
    pub pushed_count: usize,
    pub synced_at: String,
    pub message: String,
}

fn sanitize_export_subfolder(raw: &str) -> Result<PathBuf, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(PathBuf::from("Forma"));
    }

    let mut clean = PathBuf::new();
    for comp in Path::new(trimmed).components() {
        match comp {
            Component::Normal(seg) => clean.push(seg),
            Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err(format!(
                    "导出子目录不允许包含上级目录或绝对路径：{trimmed}"
                ));
            }
        }
    }

    if clean.as_os_str().is_empty() {
        Ok(PathBuf::from("Forma"))
    } else {
        Ok(clean)
    }
}

fn scan_markdown_files(
    root: &Path,
    dir: &Path,
    exclude_sub: &str,
    out: &mut Vec<(String, PathBuf)>,
    limit_plus_one: usize,
) {
    if out.len() >= limit_plus_one {
        return;
    }
    let Ok(read_dir) = fs::read_dir(dir) else {
        return;
    };
    let mut entries: Vec<_> = read_dir.flatten().collect();
    entries.sort_by_key(|e| e.file_name().to_string_lossy().to_lowercase());

    let normalized_exclude = exclude_sub
        .replace('\\', "/")
        .trim_matches('/')
        .to_lowercase();

    for entry in entries {
        if out.len() >= limit_plus_one {
            break;
        }
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();
        let Ok(rel) = path.strip_prefix(root) else {
            continue;
        };
        let rel_posix = rel.to_string_lossy().replace('\\', "/");

        if path.is_dir() {
            if IGNORED_DIRS.contains(&name.as_str()) {
                continue;
            }
            if !normalized_exclude.is_empty() && rel_posix.to_lowercase() == normalized_exclude {
                continue;
            }
            scan_markdown_files(root, &path, exclude_sub, out, limit_plus_one);
        } else if path.is_file() {
            let lower = name.to_lowercase();
            if lower.ends_with(".md") || lower.ends_with(".markdown") {
                out.push((rel_posix, path));
            }
        }
    }
}

fn mtime_iso_approx(path: &Path) -> String {
    let secs = fs::metadata(path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_secs())
        .unwrap_or(0);
    format!("{secs}")
}

#[tauri::command]
pub async fn inspect_native_vault(vault_path: String) -> VaultInspectResult {
    match tauri::async_runtime::spawn_blocking(move || inspect_native_vault_sync(&vault_path)).await
    {
        Ok(res) => res,
        Err(e) => VaultInspectResult {
            ok: false,
            markdown_count: 0,
            message: format!("扫描任务异常：{e}"),
        },
    }
}

fn inspect_native_vault_sync(vault_path: &str) -> VaultInspectResult {
    let trimmed = vault_path.trim();
    if trimmed.is_empty() {
        return VaultInspectResult {
            ok: false,
            markdown_count: 0,
            message: "请先选择或填写本地 Obsidian / Markdown 文件夹路径".into(),
        };
    }
    let root = Path::new(trimmed);
    if !root.is_dir() {
        return VaultInspectResult {
            ok: false,
            markdown_count: 0,
            message: format!("找不到有效目录：{trimmed}"),
        };
    }
    let mut files = Vec::new();
    scan_markdown_files(root, root, "Forma", &mut files, MAX_SCAN_FILES + 1);
    let truncated = files.len() > MAX_SCAN_FILES;
    if truncated {
        files.truncate(MAX_SCAN_FILES);
    }
    let suffix = if truncated {
        format!("（已达单次 {MAX_SCAN_FILES} 篇扫描上限，超出部分未计入）")
    } else {
        String::new()
    };
    VaultInspectResult {
        ok: true,
        markdown_count: files.len(),
        message: format!(
            "原生直连扫描成功，共发现 {} 篇 Markdown 笔记{suffix}",
            files.len()
        ),
    }
}

#[tauri::command]
pub async fn sync_native_vault(
    workspace: Value,
    vault_path: String,
    export_subfolder: String,
    import_markdown_to_knowledge: bool,
    now_iso: String,
) -> Result<VaultSyncOutput, String> {
    tauri::async_runtime::spawn_blocking(move || {
        sync_native_vault_sync(
            workspace,
            &vault_path,
            &export_subfolder,
            import_markdown_to_knowledge,
            &now_iso,
        )
    })
    .await
    .map_err(|e| format!("Vault sync task failed: {e}"))?
}

fn sync_native_vault_sync(
    mut workspace: Value,
    vault_path: &str,
    export_subfolder: &str,
    import_markdown_to_knowledge: bool,
    now_iso: &str,
) -> Result<VaultSyncOutput, String> {
    let root = Path::new(vault_path.trim());
    if !root.is_dir() {
        return Err(format!("笔记库路径无效：{}", vault_path.trim()));
    }

    let safe_rel_sub = sanitize_export_subfolder(export_subfolder)?;
    let export_sub_posix = safe_rel_sub.to_string_lossy().replace('\\', "/");
    let export_dir = root.join(&safe_rel_sub);
    if !export_dir.starts_with(root) {
        return Err("导出目录超出笔记库根目录范围".to_string());
    }

    let mut imported_count = 0usize;
    let mut truncated = false;

    if import_markdown_to_knowledge {
        let mut files = Vec::new();
        scan_markdown_files(
            root,
            root,
            &export_sub_posix,
            &mut files,
            MAX_SCAN_FILES + 1,
        );
        if files.len() > MAX_SCAN_FILES {
            truncated = true;
            files.truncate(MAX_SCAN_FILES);
        }

        let obj = workspace
            .as_object_mut()
            .ok_or_else(|| "Invalid workspace JSON object".to_string())?;
        let docs_val = obj
            .entry("knowledgeDocs".to_string())
            .or_insert_with(|| Value::Object(Map::new()));
        let docs_map = docs_val
            .as_object_mut()
            .ok_or_else(|| "knowledgeDocs is not an object".to_string())?;

        for (rel_posix, full_path) in files {
            let Ok(raw) = fs::read_to_string(&full_path) else {
                continue;
            };
            let content: String = raw.chars().take(120_000).collect();
            if content.trim().is_empty() {
                continue;
            }
            let doc_id = format!("obsidian:{rel_posix}");
            let title = rel_posix
                .strip_suffix(".md")
                .or_else(|| rel_posix.strip_suffix(".markdown"))
                .unwrap_or(&rel_posix)
                .to_string();
            let char_count = content.chars().count();
            let stamp = mtime_iso_approx(&full_path);

            let existing = docs_map.get(&doc_id);
            let unchanged = existing
                .and_then(|v| v.get("content"))
                .and_then(|v| v.as_str())
                .map(|prev| prev == content)
                .unwrap_or(false);

            if !unchanged {
                let created_at = existing
                    .and_then(|v| v.get("createdAt"))
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string())
                    .unwrap_or_else(|| now_iso.to_string());

                docs_map.insert(
                    doc_id.clone(),
                    json!({
                        "id": doc_id,
                        "title": title,
                        "sourceType": "markdown",
                        "content": content,
                        "charCount": char_count,
                        "tags": ["Obsidian", format!("fs:{stamp}")],
                        "createdAt": created_at,
                        "updatedAt": now_iso,
                    }),
                );
                imported_count += 1;
            }
        }
    }

    // Export study notes back to <vault>/<safe_rel_sub>/ using atomic writes
    fs::create_dir_all(&export_dir)
        .map_err(|e| format!("Failed to create export folder: {e}"))?;

    let mut error_lines = vec![
        "---".to_string(),
        "source: forma".to_string(),
        format!("updated: {now_iso}"),
        "tags: [forma, error-notebook]".to_string(),
        "---".to_string(),
        "".to_string(),
        "# Forma 自动错题本".to_string(),
        "".to_string(),
    ];
    if let Some(map) = workspace.get("errorNotes").and_then(|v| v.as_object()) {
        for item in map.values() {
            if item.get("deletedAt").and_then(|v| v.as_str()).is_some() {
                continue;
            }
            let mastered = item.get("mastered").and_then(|v| v.as_bool()).unwrap_or(false);
            let topic = item.get("topic").and_then(|v| v.as_str()).unwrap_or("未分类");
            let q = item.get("question").and_then(|v| v.as_str()).unwrap_or("");
            let ua = item.get("userAnswer").and_then(|v| v.as_str()).unwrap_or("");
            let ca = item.get("correctAnswer").and_then(|v| v.as_str()).unwrap_or("");
            let exp = item.get("explanation").and_then(|v| v.as_str()).unwrap_or("");
            error_lines.push(format!(
                "## {} [{topic}] {q}\n- **我的回答**：{ua}\n- **正确答案**：{ca}{}\n",
                if mastered { "✅" } else { "🔴" },
                if exp.is_empty() {
                    String::new()
                } else {
                    format!("\n- **解析**：{exp}")
                }
            ));
        }
    }

    let mut card_lines = vec![
        "---".to_string(),
        "source: forma".to_string(),
        format!("updated: {now_iso}"),
        "tags: [forma, flashcards]".to_string(),
        "---".to_string(),
        "".to_string(),
        "# Forma FSRS 记忆闪卡".to_string(),
        "".to_string(),
    ];
    if let Some(map) = workspace.get("flashcards").and_then(|v| v.as_object()) {
        for item in map.values() {
            if item.get("deletedAt").and_then(|v| v.as_str()).is_some() {
                continue;
            }
            let deck = item.get("deck").and_then(|v| v.as_str()).unwrap_or("默认卡组");
            let front = item.get("front").and_then(|v| v.as_str()).unwrap_or("");
            let back = item.get("back").and_then(|v| v.as_str()).unwrap_or("");
            let due = item
                .get("dueAt")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .chars()
                .take(10)
                .collect::<String>();
            card_lines.push(format!("### [{deck}] {front}\n\n{back}\n\n> 下次复习：`{due}`\n"));
        }
    }

    let mut mem_lines = vec![
        "---".to_string(),
        "source: forma".to_string(),
        format!("updated: {now_iso}"),
        "tags: [forma, memory]".to_string(),
        "---".to_string(),
        "".to_string(),
        "# Forma 个人长期记忆".to_string(),
        "".to_string(),
    ];
    if let Some(map) = workspace.get("memories").and_then(|v| v.as_object()) {
        for item in map.values() {
            if item.get("deletedAt").and_then(|v| v.as_str()).is_some() {
                continue;
            }
            let cat = item.get("category").and_then(|v| v.as_str()).unwrap_or("fact");
            let content = item.get("content").and_then(|v| v.as_str()).unwrap_or("");
            mem_lines.push(format!("- **[{cat}]** {content}"));
        }
    }

    atomic_write_bytes(&export_dir.join("错题本.md"), error_lines.join("\n").as_bytes())?;
    atomic_write_bytes(&export_dir.join("闪卡汇总.md"), card_lines.join("\n").as_bytes())?;
    atomic_write_bytes(&export_dir.join("个人记忆.md"), mem_lines.join("\n").as_bytes())?;

    if let Some(obj) = workspace.as_object_mut() {
        obj.insert("exportedAt".to_string(), Value::String(now_iso.to_string()));
    }

    let truncation_note = if truncated {
        format!("（笔记库超过 {MAX_SCAN_FILES} 篇，本次仅扫描前 {MAX_SCAN_FILES} 篇）")
    } else {
        String::new()
    };

    Ok(VaultSyncOutput {
        merged: workspace,
        pulled_count: imported_count,
        pushed_count: 3,
        synced_at: now_iso.to_string(),
        message: format!(
            "Tauri 原生直连 Obsidian 完成：导入/更新 {imported_count} 篇笔记，导出 3 份学习汇总到 {export_sub_posix}/{truncation_note}"
        ),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitize_export_subfolder_rejects_traversal_and_absolute_paths() {
        assert_eq!(sanitize_export_subfolder("").unwrap(), PathBuf::from("Forma"));
        assert_eq!(
            sanitize_export_subfolder("Notes/Forma").unwrap(),
            PathBuf::from("Notes").join("Forma")
        );
        assert!(sanitize_export_subfolder("../Desktop").is_err());
        assert!(sanitize_export_subfolder("Forma/../../outside").is_err());
        assert!(sanitize_export_subfolder("/etc/passwd").is_err());
        #[cfg(windows)]
        {
            assert!(sanitize_export_subfolder(r"C:\Windows\Temp").is_err());
            assert!(sanitize_export_subfolder(r"\\server\share").is_err());
        }
    }

    #[test]
    fn sync_native_vault_preserves_created_at_and_reports_truncation() {
        let dir = std::env::temp_dir().join(format!("forma-vault-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();

        fs::write(dir.join("note.md"), "# Updated content").unwrap();
        let initial_ws = json!({
            "knowledgeDocs": {
                "obsidian:note.md": {
                    "id": "obsidian:note.md",
                    "title": "note",
                    "sourceType": "markdown",
                    "content": "# Old content",
                    "createdAt": "2026-01-01T00:00:00Z",
                    "updatedAt": "2026-01-01T00:00:00Z"
                }
            },
            "errorNotes": {},
            "flashcards": {},
            "memories": {}
        });

        let out = sync_native_vault_sync(
            initial_ws,
            dir.to_str().unwrap(),
            "Forma",
            true,
            "2026-12-27T12:00:00Z",
        )
        .expect("vault sync");

        assert_eq!(out.pulled_count, 1);
        let doc = &out.merged["knowledgeDocs"]["obsidian:note.md"];
        assert_eq!(doc["createdAt"], "2026-01-01T00:00:00Z");
        assert_eq!(doc["updatedAt"], "2026-12-27T12:00:00Z");
        assert!(dir.join("Forma").join("错题本.md").exists());

        // Verify >200 files truncation warning
        for i in 0..205 {
            fs::write(dir.join(format!("extra_{i:03}.md")), format!("note {i}")).unwrap();
        }
        let inspect = inspect_native_vault_sync(dir.to_str().unwrap());
        assert!(inspect.ok);
        assert_eq!(inspect.markdown_count, MAX_SCAN_FILES);
        assert!(inspect.message.contains("上限"));

        let _ = fs::remove_dir_all(&dir);
    }
}
