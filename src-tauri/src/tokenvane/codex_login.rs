//! Direct Codex login switching, using the existing managed accounts and live transaction engine.
use std::{fs, path::PathBuf, time::{Duration, Instant}};
use serde::Serialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use tauri::{Emitter, Manager};
use crate::{app_config::AppType, store::AppState};
use crate::commands::CodexOAuthState;
use crate::live::{engine::{digest, read_current, LiveFile}, patch::{Guarded, WholeFile}};
use crate::mode::{operation::{AppWrite, FileChange}, state::PendingTarget};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct LoginStatus {
    current_account_id: Option<String>,
    auth_context: Option<String>,
    environment: String,
    error: Option<String>,
    legacy_available: bool,
}

struct Snapshot {
    path: PathBuf,
    auth: Option<Vec<u8>>,
    value: Option<Value>,
    context: String,
    binding_provider: Option<String>,
    workspace_restrictions: Vec<String>,
}

pub(crate) fn legacy_source() -> PathBuf {
    if let Some(root) = std::env::var_os("CC_SWITCH_TEST_HOME").or_else(|| std::env::var_os("CODEX_USAGE_TEST_DATA_DIR")) {
        return PathBuf::from(root).join("legacy-codex-accounts/accounts.json");
    }
    dirs::data_dir().unwrap_or_default().join("com.ccusage.codex.desktop/codex-accounts/accounts.json")
}

pub(crate) fn legacy_marker() -> PathBuf {
    crate::config::get_app_config_dir().join("legacy-codex-accounts-v1.json")
}

fn snapshot(state: &AppState) -> Result<Snapshot, String> {
    let root = crate::codex_config::get_codex_config_dir();
    if root.to_string_lossy().starts_with(r"\\wsl") {
        return Err("当前一键切换支持本机 Codex；WSL 登录请在对应环境中管理。".into());
    }
    #[cfg(windows)] let system = super::native_windows::system_directory().map_err(|_| "Codex 存在系统登录策略，无法安全切换。")?;
    #[cfg(not(windows))] let system = PathBuf::from("/etc/codex");
    let mut configs = Vec::new();
    let mut workspace_restrictions = Vec::new();
    for directory in [&root, &system] {
        for name in ["managed_config.toml", "requirements.toml"] {
            if directory.join(name).try_exists().map_err(|_| "无法检查 Codex 登录策略。")? {
                return Err("Codex 存在管理策略，请使用其指定的登录方式。".into());
            }
        }
        let config_path = directory.join("config.toml");
        let text = match fs::read_to_string(&config_path) {
            Ok(text) => text,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => String::new(),
            Err(_) => return Err("无法读取 Codex 配置。".into()),
        };
        let config: toml::Value = toml::from_str(&text).map_err(|_| "Codex 配置无法解析，请先修复配置。")?;
        if config.get("cli_auth_credentials_store").is_some_and(|mode| mode.as_str() != Some("file")) {
            return Err("当前 Codex 使用钥匙串或临时凭据；一键切换仅支持文件式登录，未修改登录。".into());
        }
        if config.get("forced_login_method").is_some_and(|mode| mode.as_str() != Some("chatgpt")) {
            return Err("Codex 配置限制了登录方式，不能切到 ChatGPT 账号。".into());
        }
        if let Some(workspace) = config.get("forced_chatgpt_workspace_id").and_then(toml::Value::as_str) {
            workspace_restrictions.push(workspace.to_owned());
        }
        if config.get("forced_chatgpt_workspace_id").is_some_and(|workspace| workspace.as_str().is_none()) {
            return Err("Codex workspace 限制格式无效，请先检查配置。".into());
        }
        configs.push(json!([config_path, text]));
    }
    let path = crate::codex_config::get_codex_auth_path();
    let auth = read_current(&path).map_err(|_| "无法读取 Codex 登录文件，未修改登录。")?;
    let value = auth.as_deref().map(serde_json::from_slice::<Value>).transpose().map_err(|_| "Codex 登录文件损坏，请先检查或重新登录。")?;
    if value.as_ref().is_some_and(|value| !value.is_object()) { return Err("Codex 登录文件格式无效。".into()); }
    let mode = crate::mode::current::mode_state(&AppType::Codex);
    let provider = if mode.is_proxy() && mode.attached {
        mode.proxy_route.as_deref().map(|id| state.db.get_provider_by_id(id, &AppType::Codex)).transpose().map_err(|_| "无法读取 Codex 路由状态。")?.flatten()
    } else {
        crate::mode::current::direct_provider(&state.db, &AppType::Codex).map_err(|_| "无法读取 Codex 供应商状态。")?
    };
    let binding_provider = provider.as_ref().filter(|row| crate::services::provider::codex_direct::is_official(row)).map(|row| row.id.clone());
    let marker = read_current(&crate::codex_config::get_codex_managed_oauth_live_auth_marker_path()).map_err(|_| "无法读取 Codex 登录标记。")?;
    let context = format!("{:x}", Sha256::digest(crate::config::sorted_json_bytes(&json!([path, fs::canonicalize(&path).ok(), auth, configs, mode, provider, marker])).map_err(|_| "无法核实 Codex 登录。")?));
    Ok(Snapshot { path, auth, value, context, binding_provider, workspace_restrictions })
}

fn lock(path: &std::path::Path) -> Result<fs::File, String> {
    let file = fs::OpenOptions::new().read(true).write(true).create(true).truncate(false).open(path).map_err(|_| "无法锁定 Codex 登录文件。")?;
    let deadline = Instant::now() + Duration::from_secs(3);
    loop {
        match file.try_lock() {
            Ok(()) => return Ok(file),
            Err(std::fs::TryLockError::WouldBlock) if Instant::now() < deadline => std::thread::sleep(Duration::from_millis(15)),
            _ => return Err("Codex 正在更新登录，请稍后重试。".into()),
        }
    }
}

fn switch_prepared(state: &AppState, account_id: &str, auth: &Value, expected_context: &str) -> Result<(), String> {
    let write = AppWrite::begin(&state.db, "codex").map_err(|e| e.to_string())?;
    let initial = snapshot(state)?;
    fs::create_dir_all(initial.path.parent().ok_or("Codex 路径无效")?).map_err(|_| "无法创建 Codex 配置目录。")?;
    let _outer = lock(&initial.path.parent().unwrap().join("auth.lock"))?;
    let resolved = fs::canonicalize(&initial.path).unwrap_or_else(|_| initial.path.clone());
    let _inner = lock(&resolved.with_extension("json.lock"))?;
    let current = snapshot(state)?;
    if current.context != expected_context { return Err("Codex 登录或配置已变化；本次未切换，请刷新后重试。".into()); }
    let workspace = auth.pointer("/tokens/account_id").and_then(Value::as_str).ok_or("目标账号缺少 workspace，请重新登录。")?;
    if current.workspace_restrictions.iter().any(|allowed| allowed != workspace) { return Err("目标账号不属于 Codex 配置允许的 workspace。".into()); }
    let auth_patch = Guarded { expected_pre: digest(current.auth.as_deref()), then: WholeFile::Write(serde_json::to_vec_pretty(auth).map_err(|_| "无法准备 Codex 登录。")?) };
    let marker_path = crate::codex_config::get_codex_managed_oauth_live_auth_marker_path();
    let marker_pre = read_current(&marker_path).map_err(|_| "无法读取 Codex 登录标记。")?;
    let marker_bytes = crate::codex_config::codex_managed_oauth_marker_bytes(auth, account_id).map_err(|_| "目标账号缺少稳定身份，请重新登录。")?.ok_or("目标账号不是可用的 ChatGPT 登录。")?;
    let marker_patch = Guarded { expected_pre: digest(marker_pre.as_deref()), then: WholeFile::Write(marker_bytes) };
    let mut target = PendingTarget::default();
    if let Some(provider_id) = current.binding_provider {
        target.extra.insert("codexLoginBinding".into(), json!({"providerId":provider_id,"accountId":account_id}));
    }
    write.run("codex-account-login", &[
        FileChange { file: LiveFile::private(current.path.clone()), patch: &auth_patch },
        FileChange { file: LiveFile::private(marker_path), patch: &marker_patch },
    ], target).map_err(|e| e.to_string())?;
    let actual: Value = serde_json::from_slice(&fs::read(current.path).map_err(|_| "无法核实 Codex 切换结果。")?).map_err(|_| "无法核实 Codex 切换结果。")?;
    if actual.pointer("/tokens/account_id") != auth.pointer("/tokens/account_id") || crate::codex_config::extract_codex_auth_user_identity(&actual) != crate::codex_config::extract_codex_auth_user_identity(auth) {
        return Err("Codex 登录在切换后又发生变化，请刷新检查当前账号。".into());
    }
    Ok(())
}

#[tauri::command]
pub(crate) async fn get_codex_native_login(state: tauri::State<'_, AppState>, codex_state: tauri::State<'_, CodexOAuthState>) -> Result<LoginStatus, String> {
    let environment = crate::codex_config::get_codex_config_dir().display().to_string();
    let legacy_available = legacy_source().is_file() && !legacy_marker().exists() && !codex_state.0.tokenvane_accounts_imported().await;
    match snapshot(state.inner()) {
        Ok(snapshot) => Ok(LoginStatus { current_account_id: codex_state.0.account_id_for_native_auth(snapshot.value.as_ref()).await, auth_context: Some(snapshot.context), environment, error: None, legacy_available }),
        Err(error) => Ok(LoginStatus { current_account_id: None, auth_context: None, environment, error: Some(error), legacy_available }),
    }
}

#[tauri::command]
pub(crate) async fn switch_codex_native_login(app: tauri::AppHandle, state: tauri::State<'_, AppState>, codex_state: tauri::State<'_, CodexOAuthState>, account_id: String, expected_auth_context: String) -> Result<Value, String> {
    let _switch = crate::mode::controller::lock_settled(state.inner(), &AppType::Codex).await.map_err(|e| e.to_string())?;
    let before = snapshot(state.inner())?;
    if before.context != expected_auth_context { return Err("Codex 登录或配置已变化，请刷新后重试。".into()); }
    if let Some(current) = before.value.as_ref().filter(|value| crate::codex_config::codex_auth_has_credential_login_material(value)
        || value.get("OPENAI_API_KEY").and_then(Value::as_str).is_some_and(|key| !key.trim().is_empty())) {
        let current_id = codex_state.0.collect_tokenvane_native_auth(current).await.map_err(|_| "当前 Codex 登录无法完整保存；尚未切换，请先检查或重新登录。")?;
        codex_state.0.adopt_tokenvane_native_auth(&current_id, current).await.map_err(|_| "无法保留 Codex 当前账号的最新凭据，请刷新后重试。")?;
    }
    let lease = codex_state.0.native_login_lease(&account_id).await.map_err(|e| crate::error_for_log(&e.to_string()))?;
    let handle = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let state = handle.state::<AppState>();
        let result = switch_prepared(state.inner(), &account_id, &lease.auth, &expected_auth_context);
        drop(lease);
        result
    }).await.map_err(|_| "Codex 登录切换任务失败。")??;
    let _ = app.emit("codex-native-login-changed", ());
    crate::tray::schedule_tray_status_check(&app);
    Ok(json!({"verified":true,"restartRequired":true}))
}

#[tauri::command]
pub(crate) async fn save_current_codex_account(state: tauri::State<'_, AppState>, codex_state: tauri::State<'_, CodexOAuthState>) -> Result<String,String>{
    let login=snapshot(state.inner())?;
    let credentials=login.value.as_ref().ok_or("尚未登录 Codex")?;
    codex_state.0.collect_tokenvane_native_auth(credentials).await.map_err(|_| "无法保存该登录，请先在客户端重新登录".to_string())
}

#[tauri::command]
pub(crate) async fn import_legacy_codex_accounts(codex_state: tauri::State<'_, CodexOAuthState>) -> Result<Value, String> {
    codex_state.0.import_tokenvane_accounts(&legacy_source(), &legacy_marker()).await.map_err(|e| crate::error_for_log(&e.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tokenvane_native_login_changes_credentials_and_binding_without_changing_config() {
        let home = crate::test_support::TestHome::new();
        let root = home.path().join(".codex");
        fs::create_dir_all(&root).unwrap();
        let config = "# retained settings\nmodel = 'gpt-5.1'\n[mcp_servers.local]\ncommand = 'retained-command'\n";
        fs::write(root.join("config.toml"), config).unwrap();
        let auth = |user: &str, access: &str| crate::codex_config::codex_managed_oauth_auth_value("shared-workspace", access, Some(&crate::codex_config::test_codex_id_token(user)), &format!("refresh-{user}"), "2026-12-02T00:00:00Z");
        let a = auth("user-a", "access-a");
        let b = auth("user-b", "access-b");
        let save = |value: &Value| fs::write(root.join("auth.json"), serde_json::to_vec(value).unwrap()).unwrap();
        save(&a);
        let db = std::sync::Arc::new(crate::database::Database::memory().unwrap());
        let state = AppState::new(db.clone());
        let mut provider = crate::provider::Provider::with_id("official".into(), "Official".into(), json!({"auth":{},"config":""}), None);
        provider.category = Some("official".into());
        provider.meta = Some(serde_json::from_value(json!({"custom_endpoints": {
            "https://one.example.test": {"url":"https://one.example.test","addedAt":1},
            "https://two.example.test": {"url":"https://two.example.test","addedAt":2},
            "https://three.example.test": {"url":"https://three.example.test","addedAt":3}
        }})).unwrap());
        assert_eq!(provider.meta.as_ref().unwrap().custom_endpoints.len(), 3);
        db.save_provider(&AppType::Codex, &provider).unwrap();
        db.set_current_provider(&AppType::Codex, "official").unwrap();
        crate::settings::set_current_provider(&AppType::Codex, Some("official")).unwrap();
        let stale = snapshot(&state).unwrap().context;
        for _ in 0..20 { assert_eq!(snapshot(&state).unwrap().context, stale); }
        let refreshed_a = auth("user-a", "newer-access-a");
        save(&refreshed_a);
        assert!(switch_prepared(&state, "b", &b, &stale).is_err());
        assert_eq!(serde_json::from_slice::<Value>(&fs::read(root.join("auth.json")).unwrap()).unwrap(), refreshed_a);
        let context = snapshot(&state).unwrap().context;
        switch_prepared(&state, "b", &b, &context).unwrap();
        let actual: Value = serde_json::from_slice(&fs::read(root.join("auth.json")).unwrap()).unwrap();
        assert_eq!(actual, b);
        assert_eq!(fs::read_to_string(root.join("config.toml")).unwrap(), config);
        let provider = db.get_provider_by_id("official", &AppType::Codex).unwrap().unwrap();
        assert_eq!(crate::services::provider::ProviderService::managed_codex_oauth_account_id(&provider).as_deref(), Some("b"));
        assert_eq!(db.get_current_provider(&AppType::Codex).unwrap().as_deref(), Some("official"));
        fs::write(root.join("config.toml"), "cli_auth_credentials_store = 'keyring'\n").unwrap();
        assert!(snapshot(&state).is_err());
        fs::write(root.join("config.toml"), "forced_chatgpt_workspace_id = 'other-workspace'\n").unwrap();
        let context = snapshot(&state).unwrap().context;
        assert!(switch_prepared(&state, "a", &a, &context).is_err());
        assert_eq!(serde_json::from_slice::<Value>(&fs::read(root.join("auth.json")).unwrap()).unwrap(), b);
        fs::write(root.join("config.toml"), "malformed = [").unwrap();
        assert!(snapshot(&state).is_err());

        // A failure after auth publication must be settled before account removal/logout.
        for logout in [false, true] {
            fs::write(root.join("config.toml"), config).unwrap();
            save(&a);
            let marker_path = crate::codex_config::get_codex_managed_oauth_live_auth_marker_path();
            crate::config::atomic_write_private(&marker_path, &crate::codex_config::codex_managed_oauth_marker_bytes(&a, "a").unwrap().unwrap()).unwrap();
            tauri::async_runtime::block_on(async {
                state.codex_oauth_manager.add_test_account_with_workspace_and_access_token("a", "shared-workspace", "access-a", Some(&crate::codex_config::test_codex_id_token("user-a"))).await.unwrap();
                state.codex_oauth_manager.add_test_account_with_workspace_and_access_token("b", "shared-workspace", "access-b", Some(&crate::codex_config::test_codex_id_token("user-b"))).await.unwrap();
            });
            let context = snapshot(&state).unwrap().context;
            crate::mode::operation::failpoint::crash_at(Some("published:0"));
            let result = switch_prepared(&state, "b", &b, &context);
            crate::mode::operation::failpoint::crash_at(None);
            assert!(result.is_err());
            assert!(crate::mode::state::pending(&crate::live::engine::DeviceStore::for_device(), "codex").unwrap().unwrap().published);
            tauri::async_runtime::block_on(async {
                if logout { crate::commands::logout_codex_oauth_with_switch_lock(&state).await.unwrap(); }
                else { crate::commands::remove_codex_oauth_account_with_switch_lock(&state, "b").await.unwrap(); }
            });
            assert!(!root.join("auth.json").exists());
            assert!(!marker_path.exists());
            assert!(crate::mode::operation::settle(&state.db, "codex").unwrap().is_none());
            let provider = db.get_provider_by_id("official", &AppType::Codex).unwrap().unwrap();
            assert!(crate::services::provider::ProviderService::managed_codex_oauth_account_id(&provider).is_none());
        }
    }
}
