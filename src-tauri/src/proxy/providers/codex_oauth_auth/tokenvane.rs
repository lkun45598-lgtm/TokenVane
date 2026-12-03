//! TokenVane account import and a short-lived lease protecting native login publication.
use super::*;
use serde_json::{json, Value};
use std::path::Path;

pub(crate) struct NativeLoginLease {
    pub auth: Value,
    _lifecycle: tokio::sync::OwnedRwLockReadGuard<()>,
    _refresh: tokio::sync::OwnedMutexGuard<()>,
}

fn text<'a>(value: &'a Value, pointer: &str) -> Option<&'a str> {
    value.pointer(pointer)?.as_str().map(str::trim).filter(|value| !value.is_empty())
}

impl CodexOAuthManager {
    /// Save a native login before switching away, even if it was never in either account list.
    pub(crate) async fn collect_tokenvane_native_auth(&self, auth: &Value) -> Result<String, CodexOAuthError> {
        if let Some(id) = self.account_id_for_native_auth(Some(auth)).await { return Ok(id); }
        let _lifecycle = self.lifecycle_lock.write().await;
        let _persist = self.storage_lock.lock().await;
        let invalid = || CodexOAuthError::ParseError("当前 Codex 登录无法完整保存；请先检查或重新登录，尚未切换。".into());
        if text(auth, "/auth_mode").is_some_and(|mode| mode != "chatgpt") || text(auth, "/OPENAI_API_KEY").is_some() { return Err(invalid()); }
        let workspace = text(auth, "/tokens/account_id").ok_or_else(invalid)?;
        let refresh = text(auth, "/tokens/refresh_token").ok_or_else(invalid)?;
        let id_token = text(auth, "/tokens/id_token").ok_or_else(invalid)?;
        let user = crate::codex_config::extract_codex_id_token_user_identity(id_token).ok_or_else(invalid)?;
        let mut accounts = self.accounts.read().await.clone();
        if let Some(account) = accounts.values().find(|account| account.chatgpt_account_id.as_deref() == Some(workspace)
            && account.id_token.as_deref().and_then(crate::codex_config::extract_codex_id_token_user_identity).as_deref() == Some(user.as_str())) {
            return Ok(account.account_id.clone());
        }
        let claims: Value = id_token.split('.').nth(1).and_then(|value| URL_SAFE_NO_PAD.decode(value).ok()).and_then(|bytes| serde_json::from_slice(&bytes).ok()).ok_or_else(invalid)?;
        let updated = text(auth, "/last_refresh").and_then(|value| chrono::DateTime::parse_from_rfc3339(value).ok()).map(|value| value.timestamp_millis()).unwrap_or(0);
        let id = Uuid::new_v4().to_string();
        accounts.insert(id.clone(), CodexAccountData { account_id:id.clone(),chatgpt_account_id:Some(workspace.into()),email:claims.get("email").and_then(Value::as_str).map(str::to_owned),refresh_token:refresh.into(),authenticated_at:updated/1000,id_token:Some(id_token.into()),token_updated_at_ms:updated });
        let default = self.default_account_id.read().await.clone().or_else(|| Some(id.clone()));
        let store = CodexOAuthStore { version:2, accounts:accounts.clone(),default_account_id:default.clone(),tokenvane_import:self.tokenvane_import.read().await.clone() };
        self.write_store_atomic(&serde_json::to_string_pretty(&store).map_err(|_| invalid())?)?;
        *self.accounts.write().await = accounts;
        *self.default_account_id.write().await = default;
        Ok(id)
    }

    pub(crate) async fn account_id_for_native_auth(&self, auth: Option<&Value>) -> Option<String> {
        let auth = auth?;
        if text(auth, "/auth_mode").is_some_and(|mode| mode != "chatgpt") || text(auth, "/OPENAI_API_KEY").is_some() { return None; }
        let user = crate::codex_config::extract_codex_auth_user_identity(auth)?;
        let workspace = text(auth, "/tokens/account_id")?;
        self.accounts.read().await.values().find(|account| {
            account.chatgpt_account_id.as_deref() == Some(workspace)
                && account.id_token.as_deref().and_then(crate::codex_config::extract_codex_id_token_user_identity).as_deref() == Some(user.as_str())
        }).map(|account| account.account_id.clone())
    }

    pub(crate) async fn tokenvane_accounts_imported(&self) -> bool {
        self.tokenvane_import.read().await.is_some()
    }

    pub(crate) async fn adopt_tokenvane_native_auth(&self, account_id: &str, auth: &Value) -> Result<(), CodexOAuthError> {
        if self.account_id_for_native_auth(Some(auth)).await.as_deref() != Some(account_id) {
            return Err(CodexOAuthError::TokenFetchFailed("Codex 当前账号身份已变化，未覆盖凭据。".into()));
        }
        let _lifecycle = self.lifecycle_lock.read().await;
        let refresh_lock = self.get_refresh_lock(account_id).await;
        let _refresh = refresh_lock.lock().await;
        let refresh = text(auth, "/tokens/refresh_token").ok_or_else(|| CodexOAuthError::ParseError("当前登录缺少 refresh token。".into()))?;
        let updated = text(auth, "/last_refresh").and_then(|value| chrono::DateTime::parse_from_rfc3339(value).ok()).map(|value| value.timestamp_millis());
        let outcome = self.adopt_account_refresh_token_under_lock(account_id, refresh.into(), text(auth, "/tokens/id_token").map(str::to_owned), updated, RefreshTokenAdoptionMode::TimestampChecked).await?;
        if matches!(outcome, RefreshTokenAdoptionOutcome::Ambiguous | RefreshTokenAdoptionOutcome::NotManaged) {
            return Err(CodexOAuthError::TokenFetchFailed("无法确认当前凭据的刷新顺序，已保留当前登录，请重新登录后重试。".into()));
        }
        Ok(())
    }

    pub(crate) async fn native_login_lease(&self, account_id: &str) -> Result<NativeLoginLease, CodexOAuthError> {
        let bundle = self.get_valid_token_bundle_for_account(account_id).await?;
        let lifecycle = self.lifecycle_lock.clone().read_owned().await;
        let refresh = self.get_refresh_lock(account_id).await.lock_owned().await;
        let accounts = self.accounts.read().await;
        let account = accounts.get(account_id).ok_or_else(|| CodexOAuthError::AccountNotFound(account_id.into()))?;
        let cache = self.access_tokens.read().await;
        if account.refresh_token != bundle.refresh_token || account.id_token != bundle.id_token
            || account.chatgpt_account_id.as_deref() != Some(bundle.chatgpt_account_id.as_str())
            || !cache.get(account_id).is_some_and(|token| token.token == bundle.access_token && !token.is_expiring_soon()) {
            return Err(CodexOAuthError::TokenFetchFailed("目标账号凭据刚刚更新，请重试；尚未切换 Codex。".into()));
        }
        let auth = crate::codex_config::codex_managed_oauth_auth_value(&bundle.chatgpt_account_id, &bundle.access_token, bundle.id_token.as_deref(), &bundle.refresh_token, &bundle.last_refresh);
        Ok(NativeLoginLease { auth, _lifecycle: lifecycle, _refresh: refresh })
    }

    pub(crate) async fn import_tokenvane_accounts(&self, source: &Path, marker: &Path) -> Result<Value, CodexOAuthError> {
        let _lifecycle = self.lifecycle_lock.write().await;
        let _persist = self.storage_lock.lock().await;
        if marker.exists() || self.tokenvane_import.read().await.is_some() { return Ok(json!({"imported":0,"existing":0,"skipped":0,"alreadyImported":true})); }
        let bytes = fs::read(source)?;
        let legacy: Value = serde_json::from_slice(&bytes).map_err(|_| CodexOAuthError::ParseError("旧版账号文件无法解析，原文件未修改。".into()))?;
        if legacy.get("pending").is_some_and(|pending| !pending.is_null()) || legacy.get("recovery_conflict").or_else(|| legacy.get("recoveryConflict")).and_then(Value::as_bool) == Some(true) {
            return Err(CodexOAuthError::ParseError("旧版有未完成的账号切换，请在旧版处理完成后再导入。".into()));
        }
        let records = legacy.get("accounts").and_then(Value::as_array).ok_or_else(|| CodexOAuthError::ParseError("旧版账号列表格式无效。".into()))?;
        let mut accounts = self.accounts.read().await.clone();
        if self.storage_path.exists() {
            let disk: CodexOAuthStore = serde_json::from_slice(&fs::read(&self.storage_path)?).map_err(|_| CodexOAuthError::ParseError("新版账号存储无法解析，未覆盖任何账号。".into()))?;
            if !matches!(disk.version, 1 | 2) || serde_json::to_value(&disk.accounts).ok() != serde_json::to_value(&accounts).ok() {
                return Err(CodexOAuthError::ParseError("新版账号存储已变化，请重启软件后再导入。".into()));
            }
        }
        let (mut imported, mut existing, mut skipped) = (0, 0, 0);
        let mut access_tokens = Vec::new();
        for record in records {
            let Some(credentials) = record.get("credentials") else { skipped += 1; continue; };
            let Some(workspace) = text(credentials, "/tokens/account_id") else { skipped += 1; continue; };
            let Some(refresh) = text(credentials, "/tokens/refresh_token") else { skipped += 1; continue; };
            let Some(id_token) = text(credentials, "/tokens/id_token") else { skipped += 1; continue; };
            let Some(user) = crate::codex_config::extract_codex_id_token_user_identity(id_token) else { skipped += 1; continue; };
            if text(credentials, "/OPENAI_API_KEY").is_some()
                || text(record, "/identity/workspaceId").is_some_and(|expected| expected != workspace) {
                skipped += 1; continue;
            }
            if accounts.values().any(|account| account.chatgpt_account_id.as_deref() == Some(workspace)
                && account.id_token.as_deref().and_then(crate::codex_config::extract_codex_id_token_user_identity).as_deref() == Some(user.as_str())) {
                existing += 1; continue;
            }
            let updated = text(credentials, "/last_refresh").and_then(|value| chrono::DateTime::parse_from_rfc3339(value).ok()).map(|time| time.timestamp_millis()).unwrap_or(0);
            let account_id = Uuid::new_v4().to_string();
            let account = CodexAccountData {
                account_id: account_id.clone(), chatgpt_account_id: Some(workspace.into()),
                email: text(record, "/email").map(str::to_owned), refresh_token: refresh.into(),
                authenticated_at: updated / 1000, id_token: Some(id_token.into()), token_updated_at_ms: updated,
            };
            if let Some(access) = text(credentials, "/tokens/access_token") {
                let expiry = access.split('.').nth(1).and_then(|value| URL_SAFE_NO_PAD.decode(value).ok())
                    .and_then(|bytes| serde_json::from_slice::<Value>(&bytes).ok())
                    .and_then(|claims| claims.get("exp").and_then(Value::as_i64)).and_then(|seconds| seconds.checked_mul(1000));
                if let Some(expires_at_ms) = expiry.filter(|expiry| *expiry > chrono::Utc::now().timestamp_millis() + TOKEN_REFRESH_BUFFER_MS) {
                    access_tokens.push((account_id.clone(), CachedAccessToken { token: access.into(), expires_at_ms, obtained_at_ms: updated }));
                }
            }
            accounts.insert(account_id, account);
            imported += 1;
        }
        let default = self.default_account_id.read().await.clone().or_else(|| Self::fallback_default_account_id(&accounts));
        let report = json!({"version":1,"imported":imported,"existing":existing,"skipped":skipped,"source":source,"importedAt":chrono::Utc::now().to_rfc3339()});
        let store = CodexOAuthStore { version: 2, accounts: accounts.clone(), default_account_id: default.clone(), tokenvane_import: Some(report.clone()) };
        let content = serde_json::to_string_pretty(&store).map_err(|_| CodexOAuthError::ParseError("无法准备导入账号。".into()))?;
        self.write_store_atomic(&content)?;
        *self.accounts.write().await = accounts;
        *self.default_account_id.write().await = default;
        *self.tokenvane_import.write().await = Some(report.clone());
        self.access_tokens.write().await.extend(access_tokens);
        // The durable barrier is in the same atomic store as the accounts. This separate report is optional.
        let _ = crate::tokenvane::private_storage::write(marker, &serde_json::to_vec_pretty(&report).map_err(|_| CodexOAuthError::ParseError("无法记录导入结果。".into()))?);
        Ok(report)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn tokenvane_legacy_import_preserves_existing_tokens_and_does_not_resurrect_removed_accounts() {
        let temp = crate::test_support::TestHome::new();
        let manager = CodexOAuthManager::new(temp.path().join("managed"));
        manager.add_test_account_with_user_identity("existing", "current-access", "user-a").await.unwrap();
        let a_token = crate::codex_config::test_codex_id_token("user-a");
        let b_token = crate::codex_config::test_codex_id_token("user-b");
        let source = temp.path().join("legacy.json");
        let marker = temp.path().join("imported.json");
        let record = |id: &str, token: &str| json!({"id":id,"email":format!("{id}@example.test"),"credentials":{"tokens":{"account_id":"existing","id_token":token,"refresh_token":"legacy-refresh","access_token":"legacy-access"}}});
        let bytes = serde_json::to_vec(&json!({"accounts":[record("a", &a_token), record("b", &b_token)],"pending":null})).unwrap();
        fs::write(&source, &bytes).unwrap();
        let result = manager.import_tokenvane_accounts(&source, &marker).await.unwrap();
        assert_eq!(result["imported"], 1); assert_eq!(result["existing"], 1);
        assert_eq!(manager.test_refresh_token_for_account("existing").await.as_deref(), Some("test-refresh-token"));
        assert_eq!(fs::read(&source).unwrap(), bytes);
        let imported = manager.list_accounts().await.into_iter().find(|account| account.id != "existing").unwrap();
        manager.remove_account(&imported.id).await.unwrap();
        manager.import_tokenvane_accounts(&source, &marker).await.unwrap();
        assert_eq!(manager.list_accounts().await.len(), 1);
        assert_eq!(manager.default_account_id().await.as_deref(), Some("existing"));
    }

    #[tokio::test]
    async fn tokenvane_native_lease_protects_complete_credentials_and_uses_stable_identity() {
        let temp = crate::test_support::TestHome::new();
        let manager = CodexOAuthManager::new(temp.path().into());
        manager.add_test_account_with_user_identity("a", "access-a", "user-a").await.unwrap();
        manager.add_test_account_with_workspace_and_access_token("b", "a", "access-b", Some(&crate::codex_config::test_codex_id_token("user-b"))).await.unwrap();
        let lease = manager.native_login_lease("b").await.unwrap();
        assert_eq!(manager.account_id_for_native_auth(Some(&lease.auth)).await.as_deref(), Some("b"));
        assert_eq!(lease.auth["tokens"]["access_token"], "access-b");
        assert_eq!(lease.auth["tokens"]["refresh_token"], "test-refresh-token");
        assert_eq!(manager.default_account_id().await.as_deref(), Some("a"));
        let manager = std::sync::Arc::new(manager);
        let remover = { let manager = manager.clone(); tokio::spawn(async move { manager.remove_account("b").await }) };
        tokio::task::yield_now().await;
        assert!(!remover.is_finished());
        drop(lease);
        remover.await.unwrap().unwrap();
    }

    #[tokio::test]
    async fn tokenvane_adopts_new_native_refresh_without_an_ownership_marker() {
        let home = crate::test_support::TestHome::new();
        let manager = CodexOAuthManager::new(home.path().join("managed"));
        manager.add_test_account_with_user_identity("a", "access-a", "user-a").await.unwrap();
        manager.test_set_token_updated_at_ms("a", 1000).await;
        let auth = crate::codex_config::codex_managed_oauth_auth_value("a", "new-access", Some(&crate::codex_config::test_codex_id_token("user-a")), "rotated-refresh", "1970-01-01T00:00:02Z");
        assert!(!crate::codex_config::get_codex_managed_oauth_live_auth_marker_path().exists());
        manager.adopt_tokenvane_native_auth("a", &auth).await.unwrap();
        assert_eq!(manager.test_refresh_token_for_account("a").await.as_deref(), Some("rotated-refresh"));
        let mut wrong = auth.clone(); wrong["tokens"]["id_token"] = json!(crate::codex_config::test_codex_id_token("other-user"));
        assert!(manager.adopt_tokenvane_native_auth("a", &wrong).await.is_err());
        let c = crate::codex_config::codex_managed_oauth_auth_value("c-workspace", "access-c", Some(&crate::codex_config::test_codex_id_token("user-c")), "refresh-c", "2026-12-02T00:00:00Z");
        let id = manager.collect_tokenvane_native_auth(&c).await.unwrap();
        assert_eq!(manager.collect_tokenvane_native_auth(&c).await.unwrap(), id);
        assert_eq!(manager.test_refresh_token_for_account(&id).await.as_deref(), Some("refresh-c"));
        let reloaded = CodexOAuthManager::new(home.path().join("managed"));
        assert_eq!(reloaded.account_id_for_native_auth(Some(&c)).await.as_deref(), Some(id.as_str()));
        assert_eq!(reloaded.default_account_id().await.as_deref(), Some("a"));
    }

    #[tokio::test]
    async fn tokenvane_import_barrier_survives_missing_report_deletion_logout_and_restart() {
        let home = crate::test_support::TestHome::new();
        let root = home.path().join("managed");
        let source = home.path().join("legacy.json");
        let marker = home.path().join("conflict-report.json");
        let token = crate::codex_config::test_codex_id_token("legacy-user");
        fs::write(&source, serde_json::to_vec(&json!({"accounts":[{"credentials":{"tokens":{"account_id":"workspace","id_token":token,"refresh_token":"legacy-refresh"}}}],"recovery_conflict":true})).unwrap()).unwrap();
        let manager = CodexOAuthManager::new(root.clone());
        assert!(manager.import_tokenvane_accounts(&source, &marker).await.is_err());
        let mut legacy: Value = serde_json::from_slice(&fs::read(&source).unwrap()).unwrap();
        legacy["recovery_conflict"] = json!(false);
        fs::write(&source, serde_json::to_vec(&legacy).unwrap()).unwrap();
        // A report write failure must not invalidate the barrier persisted with the accounts.
        let report = home.path().join("missing-parent/report.json");
        fs::write(home.path().join("missing-parent"), "not a directory").unwrap();
        manager.import_tokenvane_accounts(&source, &report).await.unwrap();
        assert!(!report.exists());
        let id = manager.list_accounts().await[0].id.clone();
        manager.remove_account(&id).await.unwrap();
        let manager = CodexOAuthManager::new(root.clone());
        manager.import_tokenvane_accounts(&source, &report).await.unwrap();
        assert!(manager.list_accounts().await.is_empty());
        manager.clear_auth().await.unwrap();
        let manager = CodexOAuthManager::new(root);
        manager.import_tokenvane_accounts(&source, &report).await.unwrap();
        assert!(manager.list_accounts().await.is_empty());
    }
}
