use super::{
    clients::root,
    config::get_app_config_dir,
    state::Result,
    tokenvane::{private_storage, session_file},
};
use serde_json::{json, Value};
use std::{
    io::{BufRead, Read},
    path::{Path, PathBuf},
    time::UNIX_EPOCH,
};
use tauri_plugin_opener::OpenerExt;
use walkdir::WalkDir;

fn folders(app: &str) -> Result<Vec<PathBuf>> {
    let base = root(app)?;
    let subdirs: &[&str] = match app {
        "claude" | "codebuddy" | "workbuddy" => &["projects"],
        "codex" => &["sessions", "archived_sessions"],
        "gemini" => &["tmp"],
        "openclaw" => &["agents"],
        "copilot" => &["session-state"],
        _ => &["sessions"],
    };
    Ok(subdirs.iter().map(|d| base.join(d)).collect())
}

fn is_log(path: &Path, app: &str) -> bool {
    match app {
        "gemini" => {
            path.parent().is_some_and(|p| p.ends_with("chats"))
                && path.extension().is_some_and(|s| s == "json")
        }
        "openclaw" => {
            path.parent().is_some_and(|p| p.ends_with("sessions")) && session_file::is_session_file(path)
        }
        "copilot" => path.ends_with("events.jsonl"),
        _ => session_file::is_session_file(path),
    }
}

fn message(item: &Value) -> Option<(&'static str, String)> {
    let body = item
        .get("payload")
        .or(item.get("message"))
        .or(item.get("data"))
        .unwrap_or(item);
    let role = match body
        .get("role")
        .or(body.get("type"))
        .or(item.get("type"))
        .and_then(Value::as_str)?
    {
        "user" | "user.message" => "用户",
        "assistant" | "model" | "assistant.message" => "助手",
        _ => return None,
    };
    let text = match &body["content"] {
        Value::String(s) => s.clone(),
        Value::Array(parts) => parts
            .iter()
            .filter_map(|p| p.get("text")?.as_str())
            .collect::<Vec<_>>()
            .join("\n"),
        _ => return None,
    };
    (!text.trim().is_empty()).then_some((role, text))
}

fn visit(path: &Path, mut show: impl FnMut(&str, &str) -> bool) -> Result<()> {
    let reader = session_file::open_session_file(path).map_err(|e| e.to_string())?;
    if path.extension().is_some_and(|e| e == "json") {
        let doc: Value =
            serde_json::from_reader(reader.take(64 * 1024 * 1024)).map_err(|_| "无法解析本地会话")?;
        for item in doc["messages"].as_array().ok_or("找不到会话记录")? {
            if let Some((role, text)) = message(item) {
                if !show(role, &text) {
                    break;
                }
            }
        }
    } else {
        for line in reader.lines() {
            let line = line.map_err(|e| e.to_string())?;
            if let Ok(item) = serde_json::from_str(&line) {
                if let Some((role, text)) = message(&item) {
                    if !show(role, &text) {
                        break;
                    }
                }
            }
        }
    }
    Ok(())
}

fn resolve(app: &str, id: &str) -> Result<PathBuf> {
    let (index, relative) = id.split_once('/').ok_or("缺少会话目录")?;
    let roots = folders(app)?;
    let base = roots
        .get(index.parse::<usize>().map_err(|_| "无效目录")?)
        .ok_or("未知目录")?;
    let mut path = base.clone();
    for part in relative.split('/') {
        if part.is_empty() || part.contains(['\\', ':']) || matches!(part, "." | "..") {
            return Err("无效路径".into());
        }
        path.push(part);
        let meta = path.symlink_metadata().map_err(|_| "会话已移除")?;
        if meta.is_symlink() {
            return Err("会话路径已改变".into());
        }
    }
    if !path.is_file()
        || !is_log(&path, app)
        || base.is_symlink()
        || !path
            .canonicalize()
            .map_err(|e| e.to_string())?
            .starts_with(base.canonicalize().map_err(|e| e.to_string())?)
    {
        return Err("无效的会话文件".into());
    }
    Ok(path)
}

#[tauri::command]
pub async fn studio_list_sessions(app: String, query: String) -> Result<Vec<Value>> {
    tauri::async_runtime::spawn_blocking(move||{
        let mut rows=Vec::new();
        let keyword=query.trim().to_lowercase();
        for (index,base) in folders(&app)?.iter().enumerate(){
            if !base.try_exists().map_err(|e|e.to_string())?||base.is_symlink(){continue}
            for entry in WalkDir::new(base).follow_root_links(false){
                let file=entry.map_err(|e|e.to_string())?;
                if !file.file_type().is_file()||!is_log(file.path(),&app){continue}
                let meta=file.metadata().map_err(|e|e.to_string())?;
                let modified=meta.modified().ok().and_then(|t|t.duration_since(UNIX_EPOCH).ok()).unwrap_or_default().as_secs();
                let rel=file.path().strip_prefix(base).unwrap().to_string_lossy().replace('\\',"/");
                let mut found=rel.to_lowercase().contains(&keyword);
                let mut title=None;
                let result=visit(file.path(),|_,text|{
                    title.get_or_insert_with(||text.trim().lines().next().unwrap_or("").chars().take(100).collect::<String>());
                    found|=text.to_lowercase().contains(&keyword);
                    !found
                });
                if let Err(e)=result{log::warn!("会话读取失败 {e}")}
                if found{
                    rows.push(json!({"id":format!("{index}/{rel}"),"modified":modified,"size":meta.len(),"title":title.unwrap_or(rel)}))
                }
            }
        }
        rows.sort_by_key(|r|std::cmp::Reverse(r["modified"].as_u64()));
        Ok(rows)
    }).await.map_err(|e|e.to_string())?
}

#[tauri::command]
pub async fn studio_get_session_messages(app: String, id: String) -> Result<String> {
    let path = resolve(&app, &id)?;
    tauri::async_runtime::spawn_blocking(move || {
        let mut md = String::new();
        visit(&path, |role, text| {
            md.push_str(&format!("## {role}\n\n{text}\n\n"));
            md.len() <= 32 * 1024 * 1024
        })?;
        if md.is_empty() {
            return Err("未识别到用户或助手消息".into());
        }
        if md.len() > 32 * 1024 * 1024 {
            return Err("会话正文超过 32 MiB，请打开原文件查看".into());
        }
        Ok(md)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn studio_export_session_markdown(app: String, id: String) -> Result<String> {
    let md = studio_get_session_messages(app, id).await?;
    let path = get_app_config_dir()
        .join("exports")
        .join(format!("{}.md", uuid::Uuid::new_v4()));
    private_storage::write(&path, md.as_bytes())?;
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn studio_reveal_session_path(handle: tauri::AppHandle, app: String, id: String) -> Result<()> {
    handle
        .opener()
        .reveal_item_in_dir(resolve(&app, &id)?)
        .map_err(|e| e.to_string())
}
