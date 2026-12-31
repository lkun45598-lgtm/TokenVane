//! An explicit, read-only importer. The Studio registry is the only writable database.
use super::{
    config::{get_app_config_dir, get_home_dir},
    resources::{copy_skill, segment, APPS},
    state::{self, key, Result},
    utilities::snapshot,
};
use rusqlite::{Connection, OpenFlags, Row};
use serde_json::{json, Value};

fn legacy_dir() -> std::path::PathBuf {
    #[cfg(any(test, feature = "e2e"))]
    return get_home_dir().join("fixture-v8");
    #[cfg(not(any(test, feature = "e2e")))]
    get_home_dir().join(".tokenvane")
}
fn sql_error(e: rusqlite::Error) -> String {
    format!("旧版数据库不可用 {e}")
}
fn rows(db: &Connection, table: &str, mut import: impl FnMut(&Row) -> Result<()>) -> Result<()> {
    let exists: bool = db
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?1)",
            [table],
            |row| row.get(0),
        )
        .map_err(sql_error)?;
    if !exists {
        return Ok(());
    }
    let mut query = db.prepare(&format!("SELECT * FROM {table}")).map_err(sql_error)?;
    let mut cursor = query.query([]).map_err(sql_error)?;
    while let Some(row) = cursor.next().map_err(sql_error)? {
        import(row)?
    }
    Ok(())
}
fn text<'a>(row: &'a Row, name: &str) -> Result<&'a str> {
    row.get_ref(name)
        .ok()
        .and_then(|v| v.as_str().ok())
        .ok_or_else(|| format!("旧版缺少有效的 {name}"))
}
fn decode(row: &Row, name: &str) -> Result {
    let value: Value = serde_json::from_str(text(row, name)?).map_err(|_| format!("旧版 {name} 无法解析"))?;
    if !value.is_object() {
        return Err(format!("旧版 {name} 应为对象"));
    }
    Ok(value)
}
fn enabled(row: &Row) -> Value {
    let mut apps = json!({});
    for app in APPS {
        if row
            .get::<_, bool>(format!("enabled_{app}").as_str())
            .unwrap_or(false)
        {
            apps[app] = json!(true)
        }
    }
    apps
}
fn migrate() -> Result {
    let root = legacy_dir();
    let mut db = Connection::open_with_flags(root.join("cc-switch.db"), OpenFlags::SQLITE_OPEN_READ_ONLY)
        .map_err(sql_error)?;
    let source = db.transaction().map_err(sql_error)?;
    state::edit(|dest, files| {
        snapshot(dest)?;
        let (mut added, mut kept, mut skipped) = (0, 0, 0);
        rows(&source, "providers", |row| {
            let (app, id) = (text(row, "app_type")?, text(row, "id")?);
            if !APPS.contains(&app) {
                skipped += 1;
                return Ok(());
            }
            if dest["providers"][app].get(id).is_some() {
                kept += 1;
                return Ok(());
            }
            let mut provider =
                json!({"name":text(row,"name")?,"id":id,"settingsConfig":decode(row,"settings_config")?});
            for (key, column) in [
                ("icon", "icon"),
                ("notes", "notes"),
                ("websiteUrl", "website_url"),
                ("category", "category"),
                ("iconColor", "icon_color"),
            ] {
                if let Ok(v) = text(row, column) {
                    provider[key] = json!(v)
                }
            }
            if text(row, "meta").is_ok() {
                provider["meta"] = decode(row, "meta")?
            }
            dest["providers"][app][id] = provider;
            if dest["selected"][app].is_null() && row.get::<_, bool>("is_current").unwrap_or(false) {
                dest["selected"][app] = json!(id)
            }
            if row.get::<_, bool>("in_failover_queue").unwrap_or(false) {
                let q = &mut dest["queues"][app];
                if q.is_null() {
                    *q = json!([])
                }
                q.as_array_mut().ok_or("现有队列格式错误")?.push(json!(id));
            }
            added += 1;
            Ok(())
        })?;
        rows(&source, "prompts", |row| {
            let (app, id) = (text(row, "app_type")?, text(row, "id")?);
            if !APPS.contains(&app) {
                skipped += 1;
                return Ok(());
            }
            if dest["prompts"][app].get(id).is_some() {
                kept += 1;
                return Ok(());
            }
            dest["prompts"][app][id] =
                json!({"name":text(row,"name")?,"id":id,"content":text(row,"content")?});
            added += 1;
            Ok(())
        })?;
        rows(&source, "mcp_servers", |row| {
            let id = text(row, "id")?;
            if dest["mcp"].get(id).is_some() {
                kept += 1;
                return Ok(());
            }
            dest["mcp"][id] = json!({"name":text(row,"name")?,"id":id,"server":decode(row,"server_config")?,"apps":enabled(row)});
            added += 1;
            Ok(())
        })?;
        rows(&source, "skills", |row| {
            let dir = segment(text(row, "directory")?)?;
            if dest["skills"].get(dir).is_some() {
                kept += 1;
                return Ok(());
            }
            let path = root.join("skills").join(dir);
            if !path.join("SKILL.md").is_file() {
                skipped += 1;
                return Ok(());
            }
            copy_skill(files, &path, &get_app_config_dir().join("skills").join(dir), true)?;
            dest["skills"][dir] =
                json!({"name":text(row,"name")?,"id":dir,"directory":dir,"apps":enabled(row)});
            added += 1;
            Ok(())
        })?;
        Ok(json!({"added":added,"kept":kept,"skipped":skipped}))
    })
}
#[tauri::command]
pub async fn studio_import_v8_library() -> Result {
    tauri::async_runtime::spawn_blocking(migrate)
        .await
        .map_err(|e| e.to_string())?
}
#[tauri::command]
pub fn studio_list_legacy_accounts(auth_provider: String) -> Result<Vec<Value>> {
    let name = match auth_provider.as_str() {
        "github_copilot" => "copilot_auth.json",
        "kimi_oauth" => "kimi_accounts.json",
        "workbuddy_account" => "workbuddy_accounts.json",
        "codebuddy_oauth" => "codebuddy_accounts.json",
        "xai_oauth" => "xai_oauth_auth.json",
        _ => return Ok(Vec::new()),
    };
    let doc = state::object(&legacy_dir().join(name))?;
    Ok(doc["accounts"].as_object().into_iter().flatten().enumerate().map(|(idx,(id,v))|{
        let label=["login","nickname","display_name","name","email","user_id"].iter()
            .find_map(|field|key(v,field).ok()).map(str::to_owned).unwrap_or_else(||format!("账号 {}",idx+1));
        json!({"label":label,"active":doc["default_account_id"]==*id,"plan":v["plan"].as_str(),"refresh":v["requires_reauth"]==true})
    }).collect())
}
