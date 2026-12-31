//! A profile owns only the fields it wrote. Switching must preserve unrelated settings.
use super::{
    config::get_home_dir,
    state::{self, bytes, key, read, Changes, Result},
};
use serde_json::{json, Value};
use std::{collections::HashSet, env, path::PathBuf};

pub fn root(app: &str) -> Result<PathBuf> {
    let (var, dir) = match app {
        "claude" => ("CLAUDE_CONFIG_DIR", ".claude"),
        "claude-desktop" => ("", "AppData/Roaming/Claude"),
        "codex" => ("CODEX_HOME", ".codex"),
        "gemini" => ("", ".gemini"),
        "grokbuild" => ("", ".grok"),
        "opencode" => ("OPENCODE_CONFIG_DIR", ".config/opencode"),
        "openclaw" => ("OPENCLAW_STATE_DIR", ".openclaw"),
        "hermes" => ("HERMES_HOME", ".hermes"),
        "pi" => ("PI_CODING_AGENT_DIR", ".pi/agent"),
        "omp" => ("", ".omp/agent"),
        "kimi" => ("KIMI_SHARE_DIR", ".kimi"),
        "dsh" => ("DSH_HOME", ".dsh"),
        "mcode" => ("", ".mcode"),
        "agy" => ("", ".gemini/antigravity"),
        "copilot" => ("COPILOT_HOME", ".copilot"),
        "workbuddy" => ("", ".workbuddy"),
        "codebuddy" => ("", ".codebuddy"),
        "zcode" => ("", ".zcode"),
        _ => return Err(format!("未知客户端 {app}")),
    };
    let home = get_home_dir();
    #[cfg(target_os = "macos")]
    if app == "claude-desktop" {
        return Ok(home.join("Library/Application Support/Claude"));
    }
    if !var.is_empty() {
        if let Some(path) = env::var_os(var).map(PathBuf::from).filter(|p| p.is_absolute()) {
            if !cfg!(any(test, feature = "e2e")) || path.starts_with(&home) {
                return Ok(path);
            }
        }
    }
    Ok(home.join(dir))
}
pub fn file(app: &str) -> Result<PathBuf> {
    Ok(root(app)?.join(match app {
        "codex" | "kimi" | "grokbuild" => "config.toml",
        "claude-desktop" => "claude_desktop_config.json",
        "opencode" => "opencode.json",
        "openclaw" => "openclaw.json",
        "hermes" | "dsh" => "config.yaml",
        "pi" | "omp" => "models.json",
        "copilot" | "zcode" => "config.json",
        _ => "settings.json",
    }))
}

pub fn update_doc(
    files: &mut Changes,
    path: PathBuf,
    apply: impl FnOnce(&mut Value) -> Result<()>,
) -> Result<()> {
    let ext = path
        .extension()
        .and_then(|v| v.to_str())
        .unwrap_or_default()
        .to_owned();
    if ext == "json" {
        return files.update_json(path, apply);
    }
    files.update_text(path, |raw| {
        if ext == "toml" {
            let mut doc = raw.parse::<toml_edit::DocumentMut>().map_err(|e| {
                format!(
                    "无法解析 TOML，第 {} 字节",
                    e.span().map(|s| s.start).unwrap_or(0)
                )
            })?;
            let before: Value = toml::from_str(raw).map_err(|_| "无法解析 TOML 配置")?;
            let mut after = before.clone();
            apply(&mut after)?;
            let old = before.as_object().ok_or("TOML 根节点无效")?;
            let new = after.as_object().ok_or("配置必须为对象")?;
            for k in old.keys().filter(|k| !new.contains_key(*k)) {
                doc.remove(k);
            }
            for (k, value) in new {
                if old.get(k) != Some(value) {
                    let text = toml::to_string(&json!({k:value})).map_err(|_| "无法转换为 TOML")?;
                    let mut change = text
                        .parse::<toml_edit::DocumentMut>()
                        .map_err(|_| "配置无法转换为 TOML")?;
                    doc[k] = change.remove(k).ok_or("TOML 字段缺失")?;
                }
            }
            Ok(doc.to_string())
        } else {
            let mut doc: Value = if raw.trim().is_empty() {
                json!({})
            } else {
                serde_yaml::from_str(raw).map_err(|_| "无法解析 YAML 配置")?
            };
            if !doc.is_object() {
                return Err("配置应为对象".into());
            }
            apply(&mut doc)?;
            serde_yaml::to_string(&doc).map_err(|e| e.to_string())
        }
    })
}

pub fn merge(target: &mut Value, patch: &Value) -> Result<()> {
    let Some(fields) = patch.as_object() else {
        return Err("设置必须是对象".into());
    };
    if target.is_null() {
        *target = json!({})
    }
    if !target.is_object() {
        return Err("配置字段类型冲突，保留原配置".into());
    }
    for (k, v) in fields {
        if v.is_object() {
            merge(&mut target[k], v)?
        } else if v.is_null() {
            target.as_object_mut().unwrap().remove(k);
        } else {
            target[k] = v.clone()
        }
    }
    Ok(())
}

pub fn provider<'a>(db: &'a Value, app: &str, id: &str) -> Result<&'a Value> {
    db["providers"][app].get(id).ok_or_else(|| "供应商不存在".into())
}
fn project(app: &str, id: &str, settings: &Value, files: &mut Changes) -> Result<()> {
    let live = file(app)?;
    match app {
        "codex" => {
            if let Some(text) = settings["config"].as_str() {
                let patch = toml::from_str::<Value>(text).map_err(|_| "Codex 的 TOML 格式不正确")?;
                update_doc(files, live, |doc| merge(doc, &patch))?;
            }
            if let Some(auth) = settings
                .get("auth")
                .filter(|v| v.as_object().is_some_and(|o| !o.is_empty()))
            {
                let path = root(app)?.join("auth.json");
                let before = read(&path)?;
                if let Some(data) = before.as_ref() {
                    let value: Value = serde_json::from_slice(data).map_err(|_| "请先检查现有登录信息")?;
                    if value["tokens"].is_object() {
                        return Err("当前已有 ChatGPT 登录，请先保存账号并在 Codex 内退出后设置密钥".into());
                    }
                }
                files.set(path, before, Some(bytes(auth)))?;
            }
            Ok(())
        }
        "opencode" | "openclaw" | "pi" | "omp" | "zcode" => update_doc(files, live, |doc| {
            if app == "openclaw" && !doc["models"].is_null() && !doc["models"].is_object() {
                return Err("OpenClaw 的 models 字段应为对象".into());
            }
            let parent = match app {
                "opencode" => &mut doc["provider"],
                "openclaw" => &mut doc["models"]["providers"],
                _ => &mut doc["providers"],
            };
            if !parent.is_null() && !parent.is_object() {
                return Err("供应商配置不是对象".into());
            }
            parent[id] = settings.clone();
            Ok(())
        }),
        "gemini" if settings.get("env").is_some() => {
            let vars = settings["env"].as_object().ok_or("Gemini 需要环境变量")?;
            files.update_text(root(app)?.join(".env"), |raw| {
                let mut lines = raw
                    .lines()
                    .filter(|s| {
                        !s.split_once('=')
                            .is_some_and(|(k, _)| vars.contains_key(k.trim()))
                    })
                    .map(str::to_owned)
                    .collect::<Vec<_>>();
                for (k, v) in vars {
                    let val = v.as_str().ok_or("无效的环境变量")?;
                    if val.contains(['\n', '\r']) || !k.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
                    {
                        return Err("无效的环境变量".into());
                    }
                    lines.push(format!("{k}={val}"));
                }
                Ok(lines.join("\n") + "\n")
            })
        }
        _ => update_doc(files, live, |doc| merge(doc, settings)),
    }
}
pub fn activate(db: &mut Value, files: &mut Changes, app: &str, id: &str) -> Result<()> {
    if db["takeover"][app].is_object() {
        return Err("请先停止该客户端的代理接管".into());
    }
    let target = &provider(db, app, id)?["settingsConfig"];
    if !target.is_object() {
        return Err("缺少配置内容".into());
    }
    let old_id = db["selected"][app].as_str().unwrap_or("");
    let old = &db["providers"][app][old_id]["settingsConfig"];
    let mut change = target.clone();
    if app == "claude" {
        if !change["env"].is_null() && !change["env"].is_object() {
            return Err("Claude 环境变量必须是对象".into());
        }
        for k in [
            "ANTHROPIC_API_KEY",
            "ANTHROPIC_AUTH_TOKEN",
            "ANTHROPIC_BASE_URL",
            "ANTHROPIC_MODEL",
            "ANTHROPIC_SMALL_FAST_MODEL",
        ] {
            if change["env"].get(k).is_none()
                && (old["env"].get(k).is_some()
                    || k == "ANTHROPIC_API_KEY" && change["env"].get("ANTHROPIC_AUTH_TOKEN").is_some()
                    || k == "ANTHROPIC_AUTH_TOKEN" && change["env"].get("ANTHROPIC_API_KEY").is_some())
            {
                change["env"][k] = Value::Null;
            }
        }
    }
    project(app, id, &change, files)?;
    db["selected"][app] = json!(id);
    Ok(())
}

#[tauri::command]
pub fn studio_get_providers(app: String) -> Result {
    root(&app)?;
    state::inspect(|db| Ok(db["providers"].get(&app).cloned().unwrap_or_else(|| json!({}))))
}
#[tauri::command]
pub fn studio_get_current_provider(app: String) -> Result {
    state::inspect(|db| Ok(db["selected"][&app].clone()))
}
#[tauri::command]
pub fn studio_get_config_dir(app: String) -> Result<String> {
    Ok(root(&app)?.display().to_string())
}

#[tauri::command]
pub fn studio_read_live_provider_settings(app: String) -> Result {
    let path = file(&app)?;
    let Some(raw) = read(&path)? else {
        return Ok(json!({}));
    };
    if path.ends_with("config.toml") {
        let text = String::from_utf8(raw).map_err(|_| "无法读取 TOML")?;
        return if app == "codex" {
            Ok(json!({"config":text}))
        } else {
            toml::from_str(&text).map_err(|_| "TOML 格式错误".into())
        };
    }
    if path.ends_with("config.yaml") {
        serde_yaml::from_slice(&raw).map_err(|_| "YAML 格式错误".into())
    } else {
        state::object(&path)
    }
}

fn save(app: &str, entry: &Value, replace: bool, live: bool) -> Result<()> {
    root(app)?;
    let id = key(entry, "id")?;
    key(entry, "name")?;
    if !entry["settingsConfig"].is_object() {
        return Err("需要对象格式的供应商配置".into());
    }
    state::edit(|db, files| {
        if db["providers"][app].get(id).is_some() != replace {
            return Err(if replace {
                "找不到原供应商"
            } else {
                "该供应商 ID 已存在"
            }
            .into());
        }
        db["providers"][app][id] = entry.clone();
        if live {
            activate(db, files, app, id)?
        }
        Ok(())
    })
}
#[tauri::command]
pub fn studio_add_provider(app: String, provider: Value, add_to_live: Option<bool>) -> Result<()> {
    save(&app, &provider, false, add_to_live.unwrap_or(false))
}
#[tauri::command]
pub fn studio_update_provider(app: String, provider: Value, add_to_live: Option<bool>) -> Result<()> {
    save(&app, &provider, true, add_to_live.unwrap_or(false))
}
#[tauri::command]
pub fn studio_switch_provider(app: String, id: String) -> Result<()> {
    state::edit(|db, files| activate(db, files, &app, &id))
}
#[tauri::command]
pub fn studio_delete_provider(app: String, id: String) -> Result<()> {
    state::edit(|db, _| {
        if db["selected"][&app] == id || db["takeover"][&app]["route"] == id {
            return Err("请先切换到其他供应商".into());
        }
        if db["profiles"]
            .as_object()
            .into_iter()
            .flatten()
            .any(|(_, p)| p["providers"][&app] == id)
        {
            return Err("已被配置组合引用，请先更新对应组合".into());
        }
        state::remove(&mut db["providers"][&app], &id)?;
        if let Some(queue) = db
            .get_mut("queues")
            .and_then(|q| q.get_mut(&app))
            .and_then(Value::as_array_mut)
        {
            queue.retain(|v| v != &id)
        }
        Ok(())
    })
}
#[tauri::command]
pub fn studio_get_failover_queue(app: String) -> Result {
    state::inspect(|db| Ok(db["queues"].get(&app).cloned().unwrap_or_else(|| json!([]))))
}
#[tauri::command]
pub fn studio_set_failover_queue(app: String, ids: Vec<String>) -> Result<()> {
    state::edit(|db, _| {
        if ids.iter().collect::<HashSet<_>>().len() != ids.len() {
            return Err("队列中有重复项".into());
        }
        for id in &ids {
            provider(db, &app, id)?;
        }
        db["queues"][&app] = json!(ids);
        Ok(())
    })
}

fn selected(db: &Value) -> Result {
    let choices = db["selected"]
        .as_object()
        .filter(|m| !m.is_empty())
        .ok_or("请先选用至少一个客户端的供应商")?;
    Ok(Value::Object(choices.clone()))
}
#[tauri::command]
pub fn studio_list_profiles() -> Result {
    state::inspect(|db| Ok(json!({"profiles":db["profiles"],"selected":db["selected"]})))
}
#[tauri::command]
pub fn studio_create_profile(name: String) -> Result<()> {
    if name.trim().is_empty() {
        return Err("请输入组合名称".into());
    }
    state::edit(|db, _| {
        let id = uuid::Uuid::new_v4().to_string();
        let providers = selected(db)?;
        db["profiles"][&id] = json!({"id":id,"name":name.trim(),"providers":providers});
        Ok(())
    })
}
#[tauri::command]
pub fn studio_update_profile(id: String, name: String, capture: bool) -> Result<()> {
    if name.trim().is_empty() {
        return Err("请输入组合名称".into());
    }
    state::edit(|db, _| {
        if !db["profiles"][&id].is_object() {
            return Err("未找到此组合".into());
        }
        if capture {
            db["profiles"][&id]["providers"] = selected(db)?;
        }
        db["profiles"][&id]["name"] = json!(name.trim());
        Ok(())
    })
}
#[tauri::command]
pub fn studio_apply_profile(id: String) -> Result<()> {
    state::edit(|db, files| {
        let entries = db["profiles"][&id]["providers"]
            .as_object()
            .ok_or("未找到组合")?
            .clone();
        for (app, provider) in entries {
            activate(db, files, &app, provider.as_str().ok_or("供应商编号无效")?)?;
        }
        Ok(())
    })
}
#[tauri::command]
pub fn studio_delete_profile(id: String) -> Result<()> {
    state::edit(|db, _| state::remove(&mut db["profiles"], &id).map(drop))
}
#[tauri::command]
pub fn studio_sync_current_providers_live() -> Result<()> {
    state::edit(|db, files| {
        let choices = selected(db)?;
        for (app, provider) in choices.as_object().unwrap() {
            activate(db, files, app, provider.as_str().ok_or("无效配置")?)?;
        }
        Ok(())
    })
}
#[tauri::command]
pub fn studio_get_config_status(app: String) -> Result {
    let path = file(&app)?;
    Ok(json!({"exists":path.is_file(),"path":path}))
}
#[tauri::command]
pub fn studio_import_default_config(app: String) -> Result<()> {
    if !file(&app)?.is_file() {
        return Err("没有本地配置".into());
    }
    let doc = studio_read_live_provider_settings(app.clone())?;
    let multi = match app.as_str() {
        "opencode" => Some(&doc["provider"]),
        "openclaw" => Some(&doc["models"]["providers"]),
        "pi" | "omp" | "zcode" => Some(&doc["providers"]),
        _ => None,
    };
    state::edit(|db, _| {
        if let Some(table) = multi {
            for (id, config) in table.as_object().ok_or("未发现本地供应商")? {
                if db["providers"][&app].get(id).is_some() {
                    continue;
                }
                db["providers"][&app][id] =
                    json!({"id":id,"name":config["name"].as_str().unwrap_or(id),"settingsConfig":config});
            }
        } else {
            let id = uuid::Uuid::new_v4().to_string();
            db["providers"][&app][&id] = json!({"id":id,"name":"本地配置","settingsConfig":doc});
        }
        Ok(())
    })
}
