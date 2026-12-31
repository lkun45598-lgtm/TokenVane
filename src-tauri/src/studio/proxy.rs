//! Local streaming proxy. Only the selected client's profile can supply the upstream or credentials.
use super::{
    clients,
    state::{self, key, read, Result},
    sync_utils::MutexExt,
};
use axum::{
    body::{to_bytes, Body},
    http::{Request, Response, StatusCode},
    routing::get,
    Router,
};
use serde_json::{json, Value};
use std::{
    collections::VecDeque,
    sync::{LazyLock, Mutex},
    time::{Duration, Instant},
};
use tokio::sync::oneshot;

static SERVER: Mutex<Option<oneshot::Sender<()>>> = Mutex::new(None);
static ROUTES: Mutex<()> = Mutex::new(());
static RECENT: Mutex<VecDeque<Value>> = Mutex::new(VecDeque::new());
static HTTP: LazyLock<reqwest::Client> = LazyLock::new(|| {
    reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_secs(15))
        .build()
        .expect("HTTP client")
});

pub fn running() -> bool {
    SERVER.lock_recover().as_ref().is_some_and(|s| !s.is_closed())
}

#[tauri::command]
pub fn studio_get_global_proxy_config() -> Result {
    state::inspect(|db| {
        Ok(db.get("proxy").cloned().unwrap_or_else(|| {
            json!({
                "listenAddress":"127.0.0.1","listenPort":15721,"proxyEnabled":false
            })
        }))
    })
}
fn port(value: &Value) -> Result<u16> {
    if value["listenAddress"] != "127.0.0.1" {
        return Err("代理仅监听本机 127.0.0.1".into());
    }
    value["listenPort"]
        .as_u64()
        .filter(|p| (1..=65535).contains(p))
        .map(|n| n as u16)
        .ok_or_else(|| "端口必须为 1 到 65535".into())
}
#[tauri::command]
pub fn studio_update_global_proxy_config(config: Value) -> Result<()> {
    let _lock = ROUTES.lock_recover();
    port(&config)?;
    if running() {
        return Err("请先停止代理再修改端口".into());
    }
    state::edit(|db, _| {
        db["proxy"] = config;
        Ok(())
    })
}

#[tauri::command]
pub fn studio_get_proxy_status() -> Result {
    state::inspect(|db| {
        Ok(
            json!({"running":running(),"routes":db["takeover"].as_object().into_iter().flatten()
        .map(|(app,r)|json!({"app":app,"route":r["route"],"stack":r["stack"]})).collect::<Vec<_>>()}),
        )
    })
}

fn launch() -> Result<u16> {
    let port = port(&studio_get_global_proxy_config()?)?;
    if running() {
        return Ok(port);
    }
    let listener =
        std::net::TcpListener::bind(("127.0.0.1", port)).map_err(|_| format!("无法监听端口 {port}"))?;
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    let (stop, wait) = oneshot::channel();
    let router = Router::new()
        .route("/health", get(|| async { "ok" }))
        .fallback(forward)
        .with_state(port);
    let socket = tokio::net::TcpListener::from_std(listener).map_err(|e| e.to_string())?;
    *SERVER.lock_recover() = Some(stop);
    tauri::async_runtime::spawn(async move {
        if let Err(error) = axum::serve(socket, router)
            .with_graceful_shutdown(async {
                let _ = wait.await;
            })
            .await
        {
            log::error!("代理停止 {error}");
        }
    });
    Ok(port)
}

#[tauri::command]
pub async fn studio_start_proxy_server(main: tauri::State<'_,crate::store::AppState>) -> Result<u16> {
    if main.proxy_service.is_running().await {return Err("请先停止客户端管理中的代理".into())}
    let _lock = ROUTES.lock_recover();
    launch()
}

fn endpoint(app: &str, config: &Value) -> Result<(String, String)> {
    let env = &config["env"];
    let (url, secret) = match app {
        "claude" => (
            env["ANTHROPIC_BASE_URL"].as_str(),
            env["ANTHROPIC_AUTH_TOKEN"]
                .as_str()
                .or_else(|| env["ANTHROPIC_API_KEY"].as_str()),
        ),
        "codex" => {
            let toml = config["config"]
                .as_str()
                .unwrap_or("")
                .parse::<toml::Value>()
                .map_err(|_| "Codex TOML 无效")?;
            let id = toml
                .get("model_provider")
                .and_then(|v| v.as_str())
                .unwrap_or("custom");
            let url = toml
                .get("model_providers")
                .and_then(|v| v.get(id))
                .and_then(|v| v.get("base_url"))
                .and_then(|v| v.as_str());
            return checked(url, config["auth"]["OPENAI_API_KEY"].as_str());
        }
        _ => return Err("此客户端暂不支持接管".into()),
    };
    checked(url, secret)
}
fn checked(url: Option<&str>, secret: Option<&str>) -> Result<(String, String)> {
    let base = url.ok_or("缺少供应商地址")?.trim_end_matches('/');
    let url = url::Url::parse(base).map_err(|_| "供应商地址无效")?;
    if url.host_str().is_none()
        || !matches!(url.scheme(), "https" | "http")
        || url.query().is_some()
        || url.fragment().is_some()
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return Err("供应商地址必须为 HTTP(S) 地址且不能带查询参数或登录信息".into());
    }
    let secret = secret
        .filter(|s| !s.is_empty())
        .ok_or("此供应商没有可用的静态密钥")?;
    Ok((base.to_owned(), secret.to_owned()))
}

fn restore(db: &mut Value, files: &mut state::Changes, app: &str) -> Result<()> {
    let Some(route) = db["takeover"].get(app).cloned() else {
        return Ok(());
    };
    let path = clients::file(app)?;
    let current = read(&path)?;
    if current.as_deref() != Some(key(&route, "active")?.as_bytes()) {
        return Err(format!("{app} 配置已在外部更改，未覆盖。请检查配置和接管备份"));
    }
    files.set(
        path,
        current,
        route["previous"].as_str().map(|s| s.as_bytes().to_vec()),
    )?;
    state::remove(&mut db["takeover"], app)?;
    Ok(())
}

pub fn recover() -> Result<()> {
    state::edit(|db, files| {
        let clients = db["takeover"]
            .as_object()
            .map(|m| m.keys().cloned().collect::<Vec<_>>())
            .unwrap_or_default();
        for app in clients {
            restore(db, files, &app)?
        }
        Ok(())
    })
}

#[tauri::command]
pub async fn studio_set_proxy_takeover_for_app(
    main: tauri::State<'_,crate::store::AppState>,
    app_type: String,
    enabled: bool,
    stack: Option<bool>,
    route: Option<String>,
) -> Result<()> {
    if enabled && main.proxy_service.is_running().await {return Err("请先停止客户端管理中的代理".into())}
    let _lock = ROUTES.lock_recover();
    let client = app_type.as_str();
    if !enabled {
        return state::edit(|db, files| restore(db, files, client));
    }
    let was_running = running();
    let port = launch()?;
    let outcome = state::edit(|db, files| {
        let id = route
            .as_deref()
            .or_else(|| db["selected"][client].as_str())
            .ok_or("先选供应商")?
            .to_string();
        let config = &clients::provider(db, client, &id)?["settingsConfig"];
        let (base, secret) = endpoint(client, config)?;
        let local_key = if client == "codex" {
            let auth = state::object(&clients::root("codex")?.join("auth.json"))?;
            if auth["tokens"].is_object() {
                return Err("Codex 正使用 ChatGPT 登录，请先在客户端选择密钥模式".into());
            }
            key(&auth, "OPENAI_API_KEY")?.to_owned()
        } else {
            secret.clone()
        };
        let local = format!("http://127.0.0.1:{port}");
        if points_at_proxy(&base, port) {
            return Err("代理不能指向自身".into());
        }
        if db["takeover"][client].is_object() {
            return Err("请先解除现有接管".into());
        }
        let path = clients::file(client)?;
        let before = read(&path)?;
        let old = before
            .as_deref()
            .map(std::str::from_utf8)
            .transpose()
            .map_err(|_| "无法读取原配置")?;
        let active = if client == "claude" {
            let mut value = state::object(&path)?;
            clients::merge(
                &mut value,
                &json!({"env":{"ANTHROPIC_BASE_URL":local,"ANTHROPIC_AUTH_TOKEN":secret,"ANTHROPIC_API_KEY":null}}),
            )?;
            String::from_utf8(state::bytes(&value)).unwrap()
        } else {
            let mut doc = old
                .unwrap_or("")
                .parse::<toml_edit::DocumentMut>()
                .map_err(|_| "Codex TOML 无效")?;
            let id = doc
                .get("model_provider")
                .and_then(|v| v.as_str())
                .ok_or("请先选择 Codex 供应商")?
                .to_owned();
            let target = doc
                .get_mut("model_providers")
                .and_then(|v| v.get_mut(&id))
                .and_then(|v| v.get_mut("base_url"))
                .ok_or("Codex 缺少 base_url")?;
            *target = toml_edit::value(format!("{local}/v1"));
            doc.to_string()
        };
        db["takeover"][client] =
            json!({"previous":old,"active":active,"route":id,"stack":stack.unwrap_or(false),"key":local_key});
        files.set(path, before, Some(active.into_bytes()))
    });
    if outcome.is_err() && !was_running {
        close()
    }
    outcome
}

fn close() {
    if let Some(stop) = SERVER.lock_recover().take() {
        let _ = stop.send(());
    }
}
#[tauri::command]
pub fn studio_stop_proxy_with_restore() -> Result<()> {
    let _lock = ROUTES.lock_recover();
    recover()?;
    close();
    Ok(())
}

type Reply = std::result::Result<Response<Body>, StatusCode>;
fn points_at_proxy(base: &str, port: u16) -> bool {
    url::Url::parse(base).is_ok_and(|u| {
        u.port_or_known_default() == Some(port)
            && match u.host() {
                Some(url::Host::Domain(host)) => host.trim_end_matches('.') == "localhost",
                Some(url::Host::Ipv4(ip)) => ip.is_loopback() || ip.is_unspecified(),
                Some(url::Host::Ipv6(ip)) => {
                    ip.is_loopback()
                        || ip.is_unspecified()
                        || ip.to_ipv4_mapped().is_some_and(|v| v.is_loopback())
                }
                None => true,
            }
    })
}
async fn forward(axum::extract::State(port): axum::extract::State<u16>, request: Request<Body>) -> Reply {
    let (parts, body) = request.into_parts();
    let path = parts.uri.path();
    if parts.headers.contains_key("origin") || parts.method != "POST" {
        return Err(StatusCode::FORBIDDEN);
    }
    let app = match path {
        "/v1/messages" | "/v1/messages/count_tokens" => "claude",
        "/v1/responses" | "/v1/chat/completions" | "/v1/responses/compact" => "codex",
        _ => return Err(StatusCode::NOT_FOUND),
    };
    let presented = parts
        .headers
        .get("x-api-key")
        .or_else(|| parts.headers.get("authorization"))
        .and_then(|v| v.to_str().ok())
        .map(|v| v.strip_prefix("Bearer ").unwrap_or(v))
        .ok_or(StatusCode::UNAUTHORIZED)?;
    let routes = state::inspect(|db| {
        let active = &db["takeover"][app];
        if active["key"] != presented {
            return Err("授权不符".into());
        }
        let mut ids = vec![key(active, "route")?];
        if active["stack"] == true {
            for id in db["queues"][app]
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(Value::as_str)
            {
                if !ids.contains(&id) {
                    ids.push(id)
                }
            }
        }
        let mut routes = Vec::new();
        for id in ids {
            let settings = &clients::provider(db, app, id)?["settingsConfig"];
            let (base, token) = endpoint(app, settings)?;
            routes.push((
                id.to_string(),
                base,
                token,
                settings["env"]["ANTHROPIC_AUTH_TOKEN"].is_string(),
            ));
        }
        Ok(routes)
    })
    .map_err(|_| StatusCode::UNAUTHORIZED)?;
    let body = to_bytes(body, 32 << 20)
        .await
        .map_err(|_| StatusCode::PAYLOAD_TOO_LARGE)?;
    let model = serde_json::from_slice::<Value>(&body).ok().and_then(|v| {
        v["model"]
            .as_str()
            .map(|s| s.chars().take(160).collect::<String>())
    });
    let mut result = Err(StatusCode::BAD_GATEWAY);
    for (id, base, token, bearer) in routes {
        let suffix = if base.ends_with("/v1") { &path[3..] } else { path };
        let url = format!("{base}{suffix}");
        if points_at_proxy(&url, port) {
            continue;
        }
        let mut req = HTTP
            .post(url)
            .body(body.clone())
            .header("content-type", "application/json");
        req = if app == "codex" || bearer {
            req.bearer_auth(token)
        } else {
            req.header("x-api-key", token)
        };
        for k in [
            "anthropic-version",
            "anthropic-beta",
            "openai-beta",
            "accept",
            "user-agent",
        ] {
            if let Some(v) = parts.headers.get(k) {
                req = req.header(k, v)
            }
        }
        let start = Instant::now();
        let response = req.send().await;
        let status = response
            .as_ref()
            .map(|r| r.status())
            .unwrap_or(StatusCode::BAD_GATEWAY);
        {
            let mut log = RECENT.lock_recover();
            log.push_front(json!({"time":chrono::Utc::now(),"app":app,"model":model,"provider":id,"status":status.as_u16(),"ms":start.elapsed().as_millis()}));
            log.truncate(500);
        }
        let Ok(response) = response else { continue };
        let mut outgoing = Response::builder().status(status);
        for k in [
            "content-type",
            "content-encoding",
            "cache-control",
            "retry-after",
            "request-id",
        ] {
            if let Some(v) = response.headers().get(k) {
                outgoing = outgoing.header(k, v)
            }
        }
        result = outgoing
            .body(Body::from_stream(response.bytes_stream()))
            .map_err(|_| StatusCode::BAD_GATEWAY);
        if !status.is_server_error() && status != StatusCode::TOO_MANY_REQUESTS {
            break;
        }
    }
    result
}

#[tauri::command]
pub fn studio_get_request_logs() -> Vec<Value> {
    RECENT.lock_recover().iter().cloned().collect()
}
