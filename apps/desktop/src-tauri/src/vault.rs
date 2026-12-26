use serde::Serialize;
use serde_json::{json, Map, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

const IGNORED_DIRS: &[&str] = &[".git", ".obsidian", ".trash", "node_modules", "dist"];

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

fn scan_markdown_files(
    root: &Path,
    dir: &Path,
    exclude_sub: &str,
    out: &mut Vec<(String, PathBuf)>,
    max_files: usize,
) {
    if out.len() >= max_files {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    let normalized_exclude = exclude_sub.trim_matches(['/', '\\']).to_lowercase();

    for entry in entries.flatten() {
        if out.len() >= max_files {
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
            scan_markdown_files(root, &path, exclude_sub, out, max_files);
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
    // Format epoch seconds as ISO-sortable UTC timestamp fallback
    format!("{secs}")
}

#[tauri::command]
pub fn inspect_native_vault(vault_path: String) -> VaultInspectResult {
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
    scan_markdown_files(root, root, "Forma", &mut files, 200);
    VaultInspectResult {
        ok: true,
        markdown_count: files.len(),
        message: format!("原生直连扫描成功，共发现 {} 篇 Markdown 笔记", files.len()),
    }
}

#[tauri::command]
pub fn sync_native_vault(
    mut workspace: Value,
    vault_path: String,
    export_subfolder: String,
    import_markdown_to_knowledge: bool,
    now_iso: String,
) -> Result<VaultSyncOutput, String> {
    let root = Path::new(vault_path.trim());
    if !root.is_dir() {
        return Err(format!("笔记库路径无效：{}", vault_path.trim()));
    }

    let sub = export_subfolder.trim().trim_matches(['/', '\\']);
    let export_sub = if sub.is_empty() { "Forma" } else { sub };
    let mut imported_count = 0usize;

    if import_markdown_to_knowledge {
        let mut files = Vec::new();
        scan_markdown_files(root, root, export_sub, &mut files, 200);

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

            let unchanged = docs_map
                .get(&doc_id)
                .and_then(|v| v.get("content"))
                .and_then(|v| v.as_str())
                .map(|prev| prev == content)
                .unwrap_or(false);

            if !unchanged {
                docs_map.insert(
                    doc_id.clone(),
                    json!({
                        "id": doc_id,
                        "title": title,
                        "sourceType": "markdown",
                        "content": content,
                        "charCount": char_count,
                        "tags": ["Obsidian", format!("fs:{stamp}")],
                        "createdAt": now_iso,
                        "updatedAt": now_iso,
                    }),
                );
                imported_count += 1;
            }
        }
    }

    // Export study notes back to <vault>/<export_sub>/
    let export_dir = root.join(export_sub);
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

    fs::write(export_dir.join("错题本.md"), error_lines.join("\n"))
        .map_err(|e| format!("Failed to write 错题本.md: {e}"))?;
    fs::write(export_dir.join("闪卡汇总.md"), card_lines.join("\n"))
        .map_err(|e| format!("Failed to write 闪卡汇总.md: {e}"))?;
    fs::write(export_dir.join("个人记忆.md"), mem_lines.join("\n"))
        .map_err(|e| format!("Failed to write 个人记忆.md: {e}"))?;

    if let Some(obj) = workspace.as_object_mut() {
        obj.insert("exportedAt".to_string(), Value::String(now_iso.clone()));
    }

    Ok(VaultSyncOutput {
        merged: workspace,
        pulled_count: imported_count,
        pushed_count: 3,
        synced_at: now_iso,
        message: format!(
            "Tauri 原生直连 Obsidian 完成：导入/更新 {imported_count} 篇笔记，导出 3 份学习汇总到 {export_sub}/"
        ),
    })
}
