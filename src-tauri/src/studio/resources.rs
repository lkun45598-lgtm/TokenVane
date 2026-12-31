//! Shared MCP definitions, prompt selection and Skill snapshots.
use super::{
    clients::{self, root, update_doc},
    config::{get_app_config_dir, get_home_dir},
    state::{self, key, read, Changes, Result},
};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    fs,
    path::{Component, Path, PathBuf},
};
use walkdir::WalkDir;

pub const APPS: [&str; 18] = [
    "claude",
    "claude-desktop",
    "codex",
    "gemini",
    "opencode",
    "openclaw",
    "hermes",
    "pi",
    "omp",
    "agy",
    "dsh",
    "workbuddy",
    "codebuddy",
    "copilot",
    "kimi",
    "grokbuild",
    "zcode",
    "mcode",
];
pub fn segment(name: &str) -> Result<&str> {
    let path = Path::new(name);
    if !matches!(path.components().next(), Some(Component::Normal(_)))
        || path.components().count() != 1
        || name.contains(['\\', '/', ':', '\0'])
        || name.trim() != name
        || name.ends_with('.')
    {
        return Err("无效的文件名".into());
    }
    Ok(name)
}
fn mcp_path(app: &str) -> Result<(PathBuf, &'static str)> {
    let dir = root(app)?;
    let pair = match app {
        "claude" => (get_home_dir().join(".claude.json"), "mcpServers"),
        "codex" => (dir.join("config.toml"), "mcp_servers"),
        "opencode" => (dir.join("opencode.json"), "mcp"),
        "hermes" => (dir.join("config.yaml"), "mcp_servers"),
        "agy" => (dir.join("mcp_config.json"), "mcpServers"),
        "copilot" => (dir.join("mcp-config.json"), "mcpServers"),
        "claude-desktop" | "gemini" => (clients::file(app)?, "mcpServers"),
        _ => (dir.join("mcp.json"), "mcpServers"),
    };
    Ok(pair)
}
fn project_mcp(files: &mut Changes, app: &str, item: &Value, enable: bool) -> Result<()> {
    let (path, field) = mcp_path(app)?;
    let id = key(item, "id")?;
    if !enable && !path.exists() {
        return Ok(());
    }
    let mut config = item["server"].clone();
    if !config.is_object() || config["command"].as_str().or(config["url"].as_str()).is_none() {
        return Err("MCP 需要 command 或 url".into());
    }
    if app == "codex" {
        config.as_object_mut().unwrap().remove("type");
    }
    if app == "opencode" {
        if let Some(command) = config["command"].as_str() {
            let mut argv = vec![json!(command)];
            if let Some(args) = config["args"].as_array() {
                argv.extend_from_slice(args)
            }
            config["type"] = json!("local");
            config["command"] = json!(argv);
            config.as_object_mut().unwrap().remove("args");
        } else {
            config["type"] = json!("remote")
        }
        config["enabled"] = json!(true);
    }
    update_doc(files, path, |doc| {
        if field == "mcp_servers" && app == "codex" && id.contains('.') {
            segment(id)?;
        }
        if doc.get(field).is_some() && !doc[field].is_object() {
            return Err("已有的 MCP 配置格式不正确".into());
        }
        if enable {
            doc[field][id] = config
        } else if let Some(table) = doc[field].as_object_mut() {
            table.remove(id);
        }
        Ok(())
    })
}
#[tauri::command]
pub fn studio_get_mcp_servers() -> Result {
    state::inspect(|db| Ok(db.get("mcp").cloned().unwrap_or_else(|| json!({}))))
}
#[tauri::command]
pub fn studio_upsert_mcp_server(server: Value) -> Result<()> {
    let id = key(&server, "id")?;
    key(&server, "name")?;
    if !server["apps"].is_object() || !server["server"].is_object() {
        return Err("MCP 数据无效".into());
    }
    state::edit(|db, files| {
        for app in APPS {
            let enabled = server["apps"][app] == true;
            if enabled || db["mcp"][id]["apps"][app] == true {
                project_mcp(files, app, &server, enabled)?
            }
        }
        db["mcp"][id] = server.clone();
        Ok(())
    })
}
#[tauri::command]
pub fn studio_toggle_mcp_app(server_id: String, app: String, enabled: bool) -> Result<()> {
    state::edit(|db, files| {
        let item = &mut db["mcp"][&server_id];
        project_mcp(files, &app, item, enabled)?;
        item["apps"][&app] = json!(enabled);
        Ok(())
    })
}
#[tauri::command]
pub fn studio_delete_mcp_server(server_id: String) -> Result<()> {
    state::edit(|db, files| {
        let item = state::remove(&mut db["mcp"], &server_id)?;
        for app in APPS {
            if item["apps"][app] == true {
                project_mcp(files, app, &item, false)?
            }
        }
        Ok(())
    })
}
#[tauri::command]
pub fn studio_import_mcp_from_apps(app: String) -> Result<usize> {
    let (path, field) = mcp_path(&app)?;
    let config = if path.extension().is_some_and(|ext| ext == "toml") {
        toml::from_str(&fs::read_to_string(path).map_err(|e| e.to_string())?)
            .map_err(|_| "无法解析 MCP 配置")?
    } else if app == "hermes" {
        serde_yaml::from_slice(&fs::read(path).map_err(|e| e.to_string())?)
            .map_err(|_| "无法解析 MCP 配置")?
    } else {
        state::object(&path)?
    };
    state::edit(|db, _| {
        let mut n = 0;
        for (id, server) in config[field].as_object().into_iter().flatten() {
            if db["mcp"].get(id).is_some() {
                continue;
            }
            db["mcp"][id] = json!({"id":id,"name":id,"server":server,"apps":{app.clone():true}});
            n += 1;
        }
        Ok(n)
    })
}

fn skills(app: &str) -> Result<PathBuf> {
    let base = root(app)?.join("skills");
    if base.is_symlink() {
        return Err("技能根目录为链接，请在实际目录管理".into());
    }
    Ok(base)
}

fn entries(root: &Path) -> Result<Vec<(PathBuf, Vec<u8>)>> {
    let mut total = 0;
    let mut all = Vec::new();
    for item in WalkDir::new(root).follow_links(false).follow_root_links(false) {
        let item = item.map_err(|e| e.to_string())?;
        if item.file_type().is_symlink() {
            return Err("技能目录内含链接，未自动复制".into());
        }
        if !item.file_type().is_file() {
            continue;
        }
        let relative = item.path().strip_prefix(root).map_err(|_| "无效目录")?;
        total += item.metadata().map_err(|e| e.to_string())?.len();
        if total > 32 << 20 || all.len() >= 2048 {
            return Err("技能文件过多或超过 32 MiB".into());
        }
        all.push((
            relative.to_owned(),
            fs::read(item.path()).map_err(|e| e.to_string())?,
        ))
    }
    if !all.iter().any(|(path, _)| path == Path::new("SKILL.md")) {
        return Err("未发现 SKILL.md".into());
    }
    Ok(all)
}

pub fn copy_skill(files: &mut Changes, source: &Path, dest: &Path, enable: bool) -> Result<()> {
    let data = entries(source)?;
    if dest.join("SKILL.md").exists() {
        entries(dest)?;
    }
    if dest.is_symlink() {
        return Err("目标是链接".into());
    }
    for (relative, content) in data {
        let path = dest.join(&relative);
        if path.ancestors().take_while(|p| *p != dest).any(Path::is_symlink) {
            return Err("目标文件路径中含有链接".into());
        }
        let current = read(&path)?;
        if current.as_ref().is_some_and(|b| *b != content) {
            return Err(format!("本地文件已修改 {}", relative.display()));
        }
        files.set(path, current, enable.then_some(content))?;
    }
    Ok(())
}
fn scan() -> Result<Vec<Value>> {
    let mut items = json!({});
    for app in APPS {
        let Ok(path) = skills(app) else { continue };
        if !path.is_dir() {
            continue;
        }
        for dir in fs::read_dir(path).map_err(|e| e.to_string())? {
            let dir = dir.map_err(|e| e.to_string())?.path();
            if dir.is_symlink() || !dir.join("SKILL.md").is_file() {
                continue;
            }
            let Some(name) = dir.file_name().and_then(|n| n.to_str()) else {
                continue;
            };
            items[name]["directory"] = json!(name);
            items[name]["apps"][app] = json!(true);
        }
    }
    Ok(items.as_object().unwrap().values().cloned().collect())
}
#[tauri::command]
pub fn studio_scan_unmanaged_skills() -> Result<Vec<Value>> {
    let found = scan()?;
    state::inspect(|db| {
        Ok(found
            .into_iter()
            .filter(|s| db["skills"].get(s["directory"].as_str().unwrap()).is_none())
            .collect())
    })
}
#[tauri::command]
pub fn studio_import_skills_from_apps(imports: Vec<Value>) -> Result<usize> {
    state::edit(|db, files| {
        let mut n = 0;
        for item in imports {
            let name = segment(key(&item, "directory")?)?;
            if db["skills"].get(name).is_some() {
                continue;
            }
            let source = APPS
                .iter()
                .filter_map(|app| skills(app).ok())
                .map(|p| p.join(name))
                .find(|p| p.join("SKILL.md").is_file())
                .ok_or("未发现技能目录")?;
            let dest = get_app_config_dir().join("skills").join(name);
            copy_skill(files, &source, &dest, true)?;
            for app in APPS {
                if item["apps"][app] == true {
                    copy_skill(files, &source, &skills(app)?.join(name), true)?
                }
            }
            db["skills"][name] = json!({"id":name,"directory":name,"name":name,"apps":item["apps"]});
            n += 1;
        }
        Ok(n)
    })
}
#[tauri::command]
pub fn studio_get_installed_skills() -> Result<Vec<Value>> {
    state::inspect(|db| {
        Ok(db["skills"]
            .as_object()
            .into_iter()
            .flat_map(|m| m.values().cloned())
            .collect())
    })
}
#[tauri::command]
pub fn studio_toggle_skill_app(id: String, app: String, enabled: bool) -> Result<()> {
    let dir = segment(&id)?;
    state::edit(|db, files| {
        if db["skills"].get(dir).is_none() {
            return Err("技能未安装".into());
        }
        copy_skill(
            files,
            &get_app_config_dir().join("skills").join(dir),
            &skills(&app)?.join(dir),
            enabled,
        )?;
        db["skills"][dir]["apps"][&app] = json!(enabled);
        Ok(())
    })
}

fn prompt_file(app: &str) -> Result<PathBuf> {
    Ok(root(app)?.join(match app {
        "claude" => "CLAUDE.md",
        "gemini" => "GEMINI.md",
        "hermes" => "SOUL.md",
        _ => "AGENTS.md",
    }))
}
#[tauri::command]
pub fn studio_get_prompts(app: String) -> Result {
    state::inspect(|db| Ok(db["prompts"].get(&app).cloned().unwrap_or_else(|| json!({}))))
}
#[tauri::command]
pub fn studio_upsert_prompt(app: String, prompt: Value) -> Result<()> {
    root(&app)?;
    let id = key(&prompt, "id")?;
    key(&prompt, "name")?;
    key(&prompt, "content")?;
    state::edit(|db, _| {
        db["prompts"][&app][id] = prompt.clone();
        Ok(())
    })
}
#[tauri::command]
pub fn studio_delete_prompt(app: String, id: String) -> Result<()> {
    state::edit(|db, _| {
        state::remove(&mut db["prompts"][&app], &id)?;
        Ok(())
    })
}
#[tauri::command]
pub fn studio_enable_prompt(app: String, id: String) -> Result<()> {
    state::edit(|db, files| {
        let path = prompt_file(&app)?;
        let before = read(&path)?;
        let content = key(&db["prompts"][&app][&id], "content")?.to_owned();
        if let Some(bytes) = &before {
            let previous = std::str::from_utf8(bytes).map_err(|_| "现有提示词编码无效")?;
            let hash = format!("{:x}", Sha256::digest(bytes));
            if previous != content && !previous.is_empty() {
                db["prompts"][&app][&hash] = json!({"name":"上一个版本","id":hash,"content":previous});
            }
        }
        files.set(path, before, Some(content.into_bytes()))
    })
}

#[tauri::command]
pub fn studio_get_prompt_file_location(app: String) -> Result<PathBuf> {
    prompt_file(&app)
}
#[tauri::command]
pub fn studio_get_current_prompt_file_content(app: String) -> Result<String> {
    let path = prompt_file(&app)?;
    String::from_utf8(read(&path)?.ok_or("还没有提示词文件")?).map_err(|_| "提示词不是 UTF-8 文本".into())
}
#[tauri::command]
pub fn studio_import_prompt_from_file(app: String) -> Result<()> {
    let content = studio_get_current_prompt_file_content(app.clone())?;
    let name = prompt_file(&app)?
        .file_name()
        .unwrap()
        .to_string_lossy()
        .into_owned();
    let id = format!("{:x}", Sha256::digest(content.as_bytes()));
    studio_upsert_prompt(app, json!({"name":name,"id":id,"content":content}))
}
#[tauri::command]
pub fn studio_open_skill_dir(handle: tauri::AppHandle, id: String) -> Result<()> {
    use tauri_plugin_opener::OpenerExt;
    let path = get_app_config_dir().join("skills").join(segment(&id)?);
    if !path.is_dir() || path.is_symlink() {
        return Err("技能目录无效".into());
    }
    handle
        .opener()
        .open_path(path.to_string_lossy(), None::<String>)
        .map_err(|e| e.to_string())
}

fn unpack_zip(data: Vec<u8>, name: String) -> Result<usize> {
    use std::io::{Cursor, Read};
    let mut zip = zip::ZipArchive::new(Cursor::new(data)).map_err(|_| "压缩包无法打开")?;
    if zip.len() > 2048 {
        return Err("压缩包条目过多".into());
    }
    let temp = tempfile::tempdir().map_err(|e| e.to_string())?;
    let dir = temp.path().join(segment(&name)?);
    let mut available = 32usize << 20;
    let mut folders = Vec::new();
    for n in 0..zip.len() {
        let file = zip.by_index(n).map_err(|_| "ZIP 条目无效")?;
        if file.is_symlink() {
            return Err("不能安装含链接的压缩包".into());
        }
        if file.is_dir() {
            continue;
        }
        let mut target = dir.clone();
        for part in file.name().split('/') {
            target.push(segment(part)?);
        }
        let parent = target.parent().ok_or("ZIP 目录错误")?;
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        let mut bytes = Vec::new();
        file.take(available as u64 + 1)
            .read_to_end(&mut bytes)
            .map_err(|e| e.to_string())?;
        available = available
            .checked_sub(bytes.len())
            .ok_or("解压后的技能包超过 32 MiB")?;
        if target.exists() {
            return Err("压缩包存在同名文件".into());
        }
        fs::write(&target, bytes).map_err(|e| e.to_string())?;
        if target.ends_with("SKILL.md") {
            folders.push(parent.to_owned())
        }
    }
    if folders.is_empty() {
        return Err("未找到 SKILL.md".into());
    }
    state::edit(|db, files| {
        for folder in &folders {
            let id = segment(
                folder
                    .file_name()
                    .and_then(|s| s.to_str())
                    .ok_or("无效的技能名")?,
            )?;
            if db["skills"].get(id).is_some() {
                return Err(format!("已安装同名技能 {id}"));
            }
            let dest = get_app_config_dir().join("skills").join(id);
            copy_skill(files, folder, &dest, true)?;
            db["skills"][id] = json!({"id":id,"name":id,"directory":id,"apps":{}});
        }
        Ok(folders.len())
    })
}
#[tauri::command]
pub async fn studio_install_skills_from_zip(name: String, data: Vec<u8>) -> Result<usize> {
    if data.len() > 16 << 20 {
        return Err("压缩包超过 16 MiB".into());
    }
    tauri::async_runtime::spawn_blocking(move || unpack_zip(data, name))
        .await
        .map_err(|e| e.to_string())?
}
#[tauri::command]
pub fn studio_uninstall_skill_unified(id: String) -> Result<()> {
    let dir = segment(&id)?;
    state::edit(|db, files| {
        let item = state::remove(&mut db["skills"], dir)?;
        let from = get_app_config_dir().join("skills").join(dir);
        for app in APPS {
            if item["apps"][app] == true {
                copy_skill(files, &from, &skills(app)?.join(dir), false)?;
            }
        }
        let key = uuid::Uuid::new_v4().to_string();
        copy_skill(
            files,
            &from,
            &get_app_config_dir().join("skill-backups").join(&key),
            true,
        )?;
        copy_skill(files, &from, &from, false)?;
        db["removedSkills"][key] = item;
        Ok(())
    })
}
#[tauri::command]
pub fn studio_get_skill_backups() -> Result {
    state::inspect(|db| Ok(db.get("removedSkills").cloned().unwrap_or_else(|| json!({}))))
}
#[tauri::command]
pub fn studio_restore_skill_backup(id: String) -> Result<()> {
    let backup = get_app_config_dir().join("skill-backups").join(segment(&id)?);
    state::edit(|db, files| {
        let mut entry = state::remove(&mut db["removedSkills"], &id)?;
        let name = segment(key(&entry, "directory")?)?.to_owned();
        if db["skills"].get(&name).is_some() {
            return Err("存在同名技能".into());
        }
        copy_skill(
            files,
            &backup,
            &get_app_config_dir().join("skills").join(&name),
            true,
        )?;
        copy_skill(files, &backup, &backup, false)?;
        entry["apps"] = json!({});
        db["skills"][name] = entry;
        Ok(())
    })
}
