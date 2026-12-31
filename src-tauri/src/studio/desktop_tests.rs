use super::{
    clients::*, config::get_app_config_dir, resources::*, sessions::*, state, test_support::EnvVars,
    utilities::*,
};
use serde_json::json;
use serial_test::serial;
use std::{fs, io::Write};

fn isolated() -> (tempfile::TempDir, EnvVars) {
    let home = tempfile::tempdir().unwrap();
    let env = EnvVars::new().set("CC_SWITCH_TEST_HOME", home.path());
    super::config::prepare().unwrap();
    (home, env)
}
fn add(app: &str, id: &str, config: serde_json::Value, live: bool) {
    studio_add_provider(
        app.into(),
        json!({"id":id,"name":id,"settingsConfig":config}),
        Some(live),
    )
    .unwrap()
}
#[test]
#[serial]
fn profile_rollback_leaves_other_clients_and_selection_unchanged() {
    let _env = isolated();
    add("claude", "a", json!({"env":{"ANTHROPIC_API_KEY":"sample"}}), true);
    add("codex", "b", json!({"config":"model = \"model-b\""}), true);
    studio_create_profile("both".into()).unwrap();
    let all = studio_list_profiles().unwrap();
    let id = all["profiles"]
        .as_object()
        .unwrap()
        .keys()
        .next()
        .unwrap()
        .clone();
    add(
        "claude",
        "c",
        json!({"env":{"ANTHROPIC_AUTH_TOKEN":"fixture"}}),
        true,
    );
    let path = file("claude").unwrap();
    let before = fs::read(&path).unwrap();
    assert!(!state::object(&path).unwrap()["env"]
        .as_object()
        .unwrap()
        .contains_key("ANTHROPIC_API_KEY"));
    fs::write(file("codex").unwrap(), "invalid = [").unwrap();
    assert!(studio_apply_profile(id.clone()).is_err());
    assert_eq!(studio_get_current_provider("claude".into()).unwrap(), "c");
    assert_eq!(fs::read(&path).unwrap(), before);
    fs::write(file("codex").unwrap(), "# preserved\nother = 42\n").unwrap();
    studio_apply_profile(id).unwrap();
    assert_eq!(studio_get_current_provider("claude".into()).unwrap(), "a");
    let text = fs::read_to_string(file("codex").unwrap()).unwrap();
    assert!(text.contains("# preserved") && text.contains("other = 42") && text.contains("model-b"));
}
#[test]
#[serial]
fn optimistic_workspace_write_and_plugin_preservation() {
    let _env = isolated();
    let save = |expected: &str, value: &str| {
        studio_write_workspace_file("hermes".into(), "USER.md".into(), value.into(), expected.into())
    };
    save("", "first").unwrap();
    let path = root("hermes").unwrap().join("memories/USER.md");
    fs::write(&path, "external").unwrap();
    assert!(save("first", "mine").is_err());
    assert_eq!(fs::read_to_string(path).unwrap(), "external");
    assert!(studio_read_workspace_file("openclaw".into(), "../auth.json".into()).is_err());
    assert!(studio_write_workspace_file("openclaw".into(), "openclaw.json".into(), "[".into(), "".into()).is_err());
    let file = file("claude").unwrap();
    fs::create_dir_all(file.parent().unwrap()).unwrap();
    fs::write(&file, r#"{"keep":"x"}"#).unwrap();
    studio_set_plugin_enabled("a@b".into(), true).unwrap();
    assert_eq!(studio_list_installed_plugins().unwrap()["a@b"], true);
    assert_eq!(state::object(&file).unwrap()["keep"], "x");
    assert!(studio_set_plugin_enabled("-h".into(), false).is_err());
}
#[test]
#[serial]
fn backups_restore_registry_and_preserve_live_config() {
    let _env = isolated();
    add("claude", "a", json!({}), false);
    studio_backup_library().unwrap();
    let name = studio_list_backups().unwrap().remove(0);
    add("claude", "b", json!({"language":"en"}), true);
    studio_restore_backup(name).unwrap();
    let items = studio_get_providers("claude".into()).unwrap();
    assert!(items["a"].is_object() && items.get("b").is_none());
    assert_eq!(state::object(&file("claude").unwrap()).unwrap()["language"], "en");
    assert_eq!(studio_list_backups().unwrap().len(), 2);
    assert!(studio_restore_backup("../library-v1.json".into()).is_err());
}
#[test]
#[serial]
fn aborted_write_recovers_previous_bytes() {
    use base64::{engine::general_purpose::STANDARD, Engine};
    let _env = isolated();
    let base = get_app_config_dir();
    let path = base.join("fixture");
    fs::write(&path, "partial").unwrap();
    let journal = base.join("pending-write.json");
    fs::write(
        &journal,
        json!([{"path":path,"before":STANDARD.encode("original"),"after":STANDARD.encode("partial")}])
            .to_string(),
    )
    .unwrap();
    state::recover().unwrap();
    assert_eq!(fs::read_to_string(&path).unwrap(), "original");
    assert!(!journal.exists());
}
#[tokio::test]
#[serial]
async fn session_search_export_and_traversal() {
    let _env = isolated();
    let base = root("codex").unwrap().join("sessions/day");
    fs::create_dir_all(&base).unwrap();
    let item=json!({"type":"response_item","payload":{"role":"user","content":[{"type":"input_text","text":"tokenvane sample"}]}}).to_string();
    let bytes = zstd::encode_all(item.as_bytes(), 1).unwrap();
    fs::write(base.join("sample.jsonl.zst"), bytes).unwrap();
    let rows = studio_list_sessions("codex".into(), "SAMPLE".into()).await.unwrap();
    assert_eq!(rows.len(), 1);
    let id = rows[0]["id"].as_str().unwrap().to_owned();
    let path = studio_export_session_markdown("codex".into(), id).await.unwrap();
    assert_eq!(
        fs::read_to_string(path).unwrap(),
        "## 用户\n\ntokenvane sample\n\n"
    );
    assert!(studio_get_session_messages("codex".into(), "0/../secret.jsonl".into())
        .await
        .is_err());
}
#[tokio::test]
#[serial]
async fn skill_zip_install_protect_manual_changes_and_restore() {
    let _env = isolated();
    let mut ar = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));
    ar.start_file("demo/SKILL.md", zip::write::SimpleFileOptions::default())
        .unwrap();
    ar.write_all(b"# demo").unwrap();
    let data = ar.finish().unwrap().into_inner();
    studio_install_skills_from_zip("example".into(), data).await.unwrap();
    studio_toggle_skill_app("demo".into(), "codex".into(), true).unwrap();
    let path = root("codex").unwrap().join("skills/demo/SKILL.md");
    fs::write(&path, "hand-updated").unwrap();
    assert!(studio_uninstall_skill_unified("demo".into()).is_err());
    assert_eq!(fs::read_to_string(&path).unwrap(), "hand-updated");
    fs::write(&path, "# demo").unwrap();
    studio_uninstall_skill_unified("demo".into()).unwrap();
    assert!(!path.exists());
    let key = studio_get_skill_backups()
        .unwrap()
        .as_object()
        .unwrap()
        .keys()
        .next()
        .unwrap()
        .clone();
    studio_restore_skill_backup(key).unwrap();
    assert_eq!(studio_get_installed_skills().unwrap()[0]["id"], "demo");
}

#[tokio::test]
#[serial]
async fn cloud_sync_is_manual_and_does_not_export_login_credentials() {
    use super::cloud::*;
    use axum::{
        body::{to_bytes, Body},
        http::{Method, Request},
        routing::any,
        Router,
    };
    use std::sync::{Arc, Mutex};
    let _env = isolated();
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let endpoint = format!("http://{}", listener.local_addr().unwrap());
    let received = Arc::new(Mutex::new(Vec::<u8>::new()));
    let holder = received.clone();
    let router = Router::new().fallback(any(move |req: Request<Body>| {
        let storage = holder.clone();
        async move {
            let expected = if req.uri().path().starts_with("/sample/") {
                "AWS4-HMAC-SHA256 "
            } else {
                "Basic "
            };
            assert!(req.headers()["authorization"]
                .to_str()
                .unwrap()
                .starts_with(expected));
            match *req.method() {
                Method::PUT => {
                    let body = to_bytes(req.into_body(), 1 << 20).await.unwrap();
                    *storage.lock().unwrap() = body.to_vec();
                    Vec::new()
                }
                Method::GET => storage.lock().unwrap().clone(),
                _ => Vec::new(),
            }
        }
    }));
    let server = tokio::spawn(async move { axum::serve(listener, router).await.unwrap() });
    state::edit(|db, _| {
        db["accounts"] = json!({"private":{"label":"local-only"}});
        Ok(())
    })
    .unwrap();
    for kind in ["webdav", "s3"] {
        let conf =
            json!({"endpoint":endpoint,"user":"test","secret":"dev","bucket":"sample","region":"us-west-2"});
        studio_save_sync_settings(kind.into(), conf).unwrap();
        assert!(studio_get_sync_settings(kind.into()).unwrap().get("secret").is_none());
        add("claude", kind, json!({}), false);
        for action in ["test", "upload", "info"] {
            studio_transfer_library(kind.into(), action.into()).await.unwrap();
        }
        let doc: serde_json::Value = serde_json::from_slice(&received.lock().unwrap()).unwrap();
        assert!(doc.get("accounts").is_none());
        studio_delete_provider("claude".into(), kind.into()).unwrap();
        studio_transfer_library(kind.into(), "download".into()).await.unwrap();
        assert!(studio_get_providers("claude".into()).unwrap()[kind].is_object());
        assert_eq!(
            state::inspect(|db| Ok(db["accounts"]["private"]["label"].clone())).unwrap(),
            "local-only"
        );
        studio_save_sync_settings(kind.into(), json!(null)).unwrap();
        assert_eq!(studio_get_sync_settings(kind.into()).unwrap(), json!({}));
    }
    server.abort();
}

#[tokio::test]
#[serial]
async fn v8_readonly_import_is_repeatable_and_preserves_user_data() {
    let (tmp, _env) = isolated();
    let old = tmp.path().join("fixture-v8");
    fs::create_dir_all(old.join("skills/tutorial")).unwrap();
    fs::write(old.join("skills/tutorial/SKILL.md"), "demo").unwrap();
    let path = old.join("cc-switch.db");
    let db = rusqlite::Connection::open(&path).unwrap();
    db.execute_batch(
        r#"
        CREATE TABLE providers(id,app_type,name,settings_config,is_current,in_failover_queue);
        INSERT INTO providers VALUES('a','claude','before','{"env":{"KEEP":"yes"}}',1,1);
        CREATE TABLE prompts(id,app_type,name,content);
        INSERT INTO prompts VALUES('p','codex','prompt','Instruction');
        CREATE TABLE mcp_servers(id,name,server_config,enabled_codex);
        INSERT INTO mcp_servers VALUES('s','server','{"command":"echo"}',1);
        CREATE TABLE skills(directory,name);
        INSERT INTO skills VALUES('tutorial','Tutorial');"#,
    )
    .unwrap();
    drop(db);
    let original = fs::read(&path).unwrap();
    let r = super::legacy::studio_import_v8_library().await.unwrap();
    assert_eq!(r["added"], 4);
    assert_eq!(studio_get_current_provider("claude".into()).unwrap(), "a");
    assert_eq!(studio_get_failover_queue("claude".into()).unwrap()[0], "a");
    assert_eq!(studio_get_mcp_servers().unwrap()["s"]["apps"]["codex"], true);
    assert_eq!(
        studio_get_prompts("codex".into()).unwrap()["p"]["content"],
        "Instruction"
    );
    assert_eq!(
        fs::read_to_string(get_app_config_dir().join("skills/tutorial/SKILL.md")).unwrap(),
        "demo"
    );
    studio_update_provider(
        "claude".into(),
        json!({"name":"mine","id":"a","settingsConfig":{}}),
        Some(false),
    )
    .unwrap();
    let r = super::legacy::studio_import_v8_library().await.unwrap();
    assert_eq!(r["kept"], 4);
    assert_eq!(studio_get_providers("claude".into()).unwrap()["a"]["name"], "mine");
    assert_eq!(fs::read(path).unwrap(), original);
    assert!(!file("claude").unwrap().exists());
}
