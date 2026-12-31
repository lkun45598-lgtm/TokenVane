use super::{
    clients::root,
    config::get_app_config_dir,
    state::{self, read, Result},
    tokenvane::private_storage,
};
use serde_json::{json, Value};
use std::{
    env,
    path::{Path, PathBuf},
};

fn day_note(name: &str) -> bool {
    name.strip_suffix(".md")
        .is_some_and(|stem| stem.len() == 10 && chrono::NaiveDate::parse_from_str(stem, "%Y-%m-%d").is_ok())
}
fn memory_dir() -> Result<PathBuf> {
    let base = root("openclaw")?.join("workspace");
    let dir = base.join("memory");
    if base.is_symlink() || dir.is_symlink() {
        return Err("不支持通过链接编辑每日记忆".into());
    }
    Ok(dir)
}
#[tauri::command]
pub fn studio_list_daily_memory_files(query: String) -> Result<Vec<String>> {
    let path = memory_dir()?;
    if !path.try_exists().map_err(|e| e.to_string())? {
        return Ok(Vec::new());
    }
    let filter = query.trim().to_lowercase();
    let mut matches = Vec::new();
    for entry in path.read_dir().map_err(|e| e.to_string())? {
        let file = entry.map_err(|e| e.to_string())?;
        let name = file.file_name().to_string_lossy().into_owned();
        if day_note(&name)
            && file.file_type().map_err(|e| e.to_string())?.is_file()
            && (name.contains(&filter)
                || std::fs::read_to_string(file.path())
                    .map_err(|e| e.to_string())?
                    .to_lowercase()
                    .contains(&filter))
        {
            matches.push(name)
        }
    }
    matches.sort_unstable_by(|a, b| b.cmp(a));
    Ok(matches)
}
#[tauri::command]
pub fn studio_delete_daily_memory_file(name: String, expected: String) -> Result<()> {
    if !day_note(&name) {
        return Err("无效的每日记忆文件名".into());
    }
    let path = workspace("openclaw", &name)?;
    state::edit(|_, changes| {
        let before = read(&path)?;
        if before.as_deref() != Some(expected.as_bytes()) {
            return Err("本机文件已更改，请重新检查".into());
        }
        let backup = get_app_config_dir()
            .join("removed-notes")
            .join(format!("{}-{name}", uuid::Uuid::new_v4()));
        changes.set(backup, None, before.clone())?;
        changes.set(path, before, None)
    })
}
#[tauri::command]
pub fn studio_open_workspace_directory(handle: tauri::AppHandle) -> Result<()> {
    use tauri_plugin_opener::OpenerExt;
    let path = root("openclaw")?.join("workspace");
    handle
        .opener()
        .open_path(path.to_string_lossy(), None::<String>)
        .map_err(|e| e.to_string())
}
fn workspace(app: &str, name: &str) -> Result<PathBuf> {
    let dir = root(app)?;
    Ok(match (app, name) {
        ("openclaw", name) if day_note(name) => {
            let path = memory_dir()?.join(name);
            if path.is_symlink() {
                return Err("不可通过链接读取记忆文件".into());
            }
            path
        }
        ("hermes", "SOUL.md" | "config.yaml") | ("openclaw", "openclaw.json") => dir.join(name),
        ("hermes", "MEMORY.md" | "USER.md") => dir.join("memories").join(name),
        (
            "openclaw",
            "AGENTS.md" | "SOUL.md" | "MEMORY.md" | "USER.md" | "TOOLS.md" | "IDENTITY.md" | "HEARTBEAT.md",
        ) => dir.join("workspace").join(name),
        _ => return Err("不支持的工作区文件".into()),
    })
}
#[tauri::command]
pub fn studio_read_workspace_file(app: String, name: String) -> Result<String> {
    String::from_utf8(read(&workspace(&app, &name)?)?.unwrap_or_default())
        .map_err(|_| "文件不是 UTF-8 文本".into())
}
#[tauri::command]
pub fn studio_write_workspace_file(app: String, name: String, content: String, expected: String) -> Result<()> {
    let path = workspace(&app, &name)?;
    let format = match name.as_str() {
        "config.yaml" => serde_yaml::from_str::<Value>(&content).is_ok_and(|v| v.is_object()),
        "openclaw.json" => json5::from_str::<Value>(&content).is_ok_and(|v| v.is_object()),
        _ => true,
    };
    if !format {
        return Err("配置文件格式错误，未保存".into());
    }
    state::edit(|_, changes| {
        changes.update_text(path, |old| {
            if old != expected {
                return Err("文件已在外部修改，请重新加载后合并".into());
            }
            Ok(content)
        })
    })
}

fn locate(command: &str) -> Option<PathBuf> {
    let path = env::var_os("PATH")?;
    env::split_paths(&path)
        .filter(|dir| dir.is_absolute())
        .find_map(|dir| {
            let exts: &[&str] = if cfg!(windows) {
                &[".exe", ".cmd", ".bat"]
            } else {
                &[""]
            };
            exts.iter()
                .map(|ext| dir.join(format!("{command}{ext}")))
                .find(|file| file.is_file())
        })
}
#[tauri::command]
pub async fn studio_get_tool_versions() -> Result<Vec<Value>> {
    let tools = [
        ("claude", "claude", "claude.com/product/claude-code"),
        ("claude-desktop", "Claude", "claude.ai/download"),
        ("codex", "codex", "github.com/openai/codex"),
        ("gemini", "gemini", "github.com/google-gemini/gemini-cli"),
        ("grokbuild", "grok", "grok.com"),
        ("opencode", "opencode", "opencode.ai"),
        ("openclaw", "openclaw", "openclaw.ai"),
        ("hermes", "hermes", "github.com/NousResearch/hermes-agent"),
        ("pi", "pi", "pi.dev"),
        ("omp", "omp", "github.com/can1357/oh-my-pi"),
        ("kimi", "kimi", "github.com/MoonshotAI/kimi-cli"),
        ("dsh", "dsh", "deepseek.com"),
        ("mcode", "mcode", "minimax.io"),
        ("agy", "agy", "antigravity.google"),
        ("copilot", "copilot", "github.com/github/copilot-cli"),
        ("workbuddy", "workbuddy", "workbuddy.cn"),
        ("codebuddy", "codebuddy", "codebuddy.ai"),
        ("zcode", "zcode", "z.ai"),
    ];
    tauri::async_runtime::spawn_blocking(move||tools.into_iter()
        .map(|(app,command,site)|json!({"app":app,"path":locate(command),"site":format!("https://{site}/")})).collect()
    ).await.map_err(|e|e.to_string())
}

fn plugin_id(id: &str) -> Result<()> {
    if id.is_empty()
        || id.len() > 250
        || id.starts_with('-')
        || id.contains("..")
        || !id
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || b"-._@".contains(&c))
    {
        return Err("请填写插件名称或 名称@市场".into());
    }
    Ok(())
}
#[tauri::command]
pub fn studio_list_installed_plugins() -> Result {
    let base = root("claude")?;
    let mut enabled = state::object(&base.join("settings.json"))?["enabledPlugins"].clone();
    if enabled.is_null() {
        enabled = json!({})
    }
    let map = enabled.as_object_mut().ok_or("插件开关格式错误")?;
    let installed = state::object(&base.join("plugins/installed_plugins.json"))?;
    if let Some(entries) = installed["plugins"].as_object() {
        for id in entries.keys() {
            map.entry(id.clone()).or_insert(json!(false));
        }
    }
    Ok(enabled)
}
#[tauri::command]
pub fn studio_set_plugin_enabled(id: String, enabled: bool) -> Result<()> {
    plugin_id(&id)?;
    state::edit(|_, changes| {
        changes.update_json(root("claude")?.join("settings.json"), |doc| {
            if !doc["enabledPlugins"].is_null() && !doc["enabledPlugins"].is_object() {
                return Err("插件开关格式错误".into());
            }
            doc["enabledPlugins"][id] = json!(enabled);
            Ok(())
        })
    })
}
async fn plugin(action: &str, id: String) -> Result<()> {
    plugin_id(&id)?;
    if cfg!(any(feature = "e2e", test)) {
        return Err("测试模式禁止更改本机插件".into());
    }
    let program = locate("claude").ok_or("找不到 Claude Code")?;
    let mut cmd = tokio::process::Command::new(program);
    #[cfg(windows)]
    cmd.creation_flags(0x08000000);
    let result = cmd
        .args(["plugin", action, &id])
        .current_dir(root("claude")?)
        .stdin(std::process::Stdio::null())
        .kill_on_drop(true)
        .output()
        .await
        .map_err(|e| e.to_string())?;
    if !result.status.success() {
        return Err(format!("Claude 插件操作失败 {}", result.status));
    }
    Ok(())
}
#[tauri::command]
pub async fn studio_install_plugin(id: String) -> Result<()> {
    plugin("install", id).await
}
#[tauri::command]
pub async fn studio_update_plugin(id: String) -> Result<()> {
    plugin("update", id).await
}
#[tauri::command]
pub async fn studio_uninstall_plugin(id: String) -> Result<()> {
    plugin("uninstall", id).await
}

fn backups() -> PathBuf {
    get_app_config_dir().join("backups")
}
pub fn snapshot(doc: &Value) -> Result<()> {
    let mut next = doc.clone();
    next.as_object_mut().ok_or("配置库格式错误")?.remove("takeover");
    let name = format!(
        "{}-{}.json",
        chrono::Local::now().format("%Y%m%d-%H%M%S"),
        uuid::Uuid::new_v4()
    );
    private_storage::write(&backups().join(name), &state::bytes(&next))
}
#[tauri::command]
pub fn studio_backup_library() -> Result<()> {
    state::inspect(snapshot)
}
#[tauri::command]
pub fn studio_list_backups() -> Result<Vec<String>> {
    let path = backups();
    if !path.try_exists().map_err(|e| e.to_string())? {
        return Ok(Vec::new());
    }
    let mut names = Vec::new();
    for file in path.read_dir().map_err(|e| e.to_string())? {
        let f = file.map_err(|e| e.to_string())?;
        if f.file_type().map_err(|e| e.to_string())?.is_file()
            && f.path().extension().is_some_and(|ext| ext == "json")
        {
            names.push(f.file_name().to_string_lossy().into_owned())
        }
    }
    names.sort_unstable_by(|a, b| b.cmp(a));
    Ok(names)
}
#[tauri::command]
pub fn studio_restore_backup(name: String) -> Result<()> {
    if !studio_list_backups()?.contains(&name) || Path::new(&name).components().count() != 1 {
        return Err("备份不存在".into());
    }
    state::edit(|doc, _| {
        if doc["takeover"].as_object().is_some_and(|m| !m.is_empty()) {
            return Err("请先停止代理接管".into());
        }
        let path = backups().join(name);
        if !path.is_file() || path.is_symlink() {
            return Err("备份已移动".into());
        }
        let data = state::object(&path)?;
        if data.get("takeover").is_some() {
            return Err("备份包含临时代理信息".into());
        }
        snapshot(doc)?;
        *doc = data;
        Ok(())
    })
}
