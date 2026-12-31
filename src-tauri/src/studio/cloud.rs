//! Explicit manual transfer of selected client settings. No accounts or remote logins.
use super::{
    config::get_app_config_dir,
    state::{self, key, Result},
    utilities::snapshot,
};
use reqwest::{header::HeaderMap, Method, Url};
use serde_json::{json, Value};
use std::time::Duration;

use crate::services::s3::{S3Credentials,build_object_url,build_bucket_url,sha256_hex,sign_request};

const FIELDS: [&str; 6] = ["providers", "profiles", "prompts", "mcp", "queues", "selected"];
const OBJECT: &str = "tokenvane-studio-v1.json";
fn connection(kind: &str) -> Result<std::path::PathBuf> {
    if !matches!(kind, "webdav" | "s3") {
        return Err("请选择 WebDAV 或 S3".into());
    }
    Ok(get_app_config_dir().join(format!("sync-{kind}.json")))
}

fn target(kind: &str, data: &Value, test: bool) -> Result<(Url, Option<S3Credentials>)> {
    let base = data["endpoint"]
        .as_str()
        .unwrap_or("")
        .trim()
        .trim_end_matches('/');
    let user = key(data, "user")?;
    let secret = key(data, "secret")?;
    let (raw, credentials) = if kind == "s3" {
        let bucket = key(data, "bucket")?;
        let region = key(data, "region")?;
        if [region, bucket, user].iter().any(|v| {
            !v.bytes()
                .all(|c| c.is_ascii_alphanumeric() || b"._-".contains(&c))
                || v.contains("..")
        }) {
            return Err("请检查存储桶、区域或访问标识".into());
        }
        let creds = S3Credentials {
            endpoint: base.into(),
            bucket: bucket.into(),
            region: region.into(),
            access_key_id: user.into(),
            secret_access_key: secret.into(),
        };
        let url = if test {
            build_bucket_url(&creds)
        } else {
            build_object_url(&creds, OBJECT)
        };
        (url, Some(creds))
    } else {
        (
            if test {
                format!("{base}/")
            } else {
                format!("{base}/{OBJECT}")
            },
            None,
        )
    };
    let url = Url::parse(&raw).map_err(|_| "存储地址无效")?;
    let local = url.scheme() == "http" && matches!(url.host_str(), Some("localhost" | "127.0.0.1" | "[::1]"));
    if !(url.scheme() == "https" || local)
        || url.password().is_some()
        || !url.username().is_empty()
        || url.query().is_some()
        || url.fragment().is_some()
        || url.host_str().is_none()
    {
        return Err("请使用不带凭据和参数的 HTTPS 地址".into());
    }
    if cfg!(any(test, feature = "e2e")) && !local {
        return Err("同步测试只连接本机".into());
    }
    Ok((url, credentials))
}

#[tauri::command]
pub fn studio_get_sync_settings(kind: String) -> Result {
    let mut doc = state::object(&connection(&kind)?)?;
    doc.as_object_mut().unwrap().remove("secret");
    Ok(doc)
}
#[tauri::command]
pub fn studio_save_sync_settings(kind: String, mut config: Value) -> Result<()> {
    let path = connection(&kind)?;
    state::edit(|_, files| {
        let before = state::read(&path)?;
        if config.is_null() {
            return files.set(path, before, None);
        }
        if !config.is_object() {
            return Err("同步配置有误".into());
        }
        if config["secret"].as_str().unwrap_or("").is_empty() {
            let old = state::object(&path)?;
            for field in ["endpoint", "user", "bucket", "region"] {
                if old[field] != config[field] {
                    return Err("地址或身份已变更，请重新填写密码或密钥".into());
                }
            }
            config["secret"] = old["secret"].clone();
        }
        target(&kind, &config, false)?;
        files.set(path, before, Some(state::bytes(&config)))
    })
}
fn export() -> Result<Vec<u8>> {
    state::inspect(|db| {
        let mut out = json!({"schema":1,"savedAt":chrono::Utc::now().to_rfc3339()});
        for name in FIELDS {
            if let Some(obj) = db[name].as_object() {
                out[name] = Value::Object(obj.clone())
            }
        }
        Ok(state::bytes(&out))
    })
}
fn import(data: &[u8], expected: &[u8]) -> Result {
    let doc: Value = serde_json::from_slice(data).map_err(|_| "远程文件不是有效 JSON")?;
    if doc["schema"] != 1 || !FIELDS.iter().any(|f| doc[*f].is_object()) {
        return Err("无法识别此版本的同步文件".into());
    }
    for field in FIELDS {
        if doc.get(field).is_some_and(|v| !v.is_object()) {
            return Err(format!("配置项无效 {field}"));
        }
    }
    state::edit(|db, _| {
        if state::bytes(db) != expected {
            return Err("本机配置已变化，请重新确认同步".into());
        }
        if db["takeover"].as_object().is_some_and(|m| !m.is_empty()) {
            return Err("请先解除代理接管".into());
        }
        snapshot(db)?;
        for field in FIELDS {
            db[field] = doc.get(field).cloned().unwrap_or_else(|| json!({}));
        }
        Ok(json!({"savedAt":doc["savedAt"]}))
    })
}

#[tauri::command]
pub async fn studio_transfer_library(kind: String, action: String) -> Result {
    let settings = state::object(&connection(&kind)?)?;
    let test = action == "test";
    let (url, credentials) = target(&kind, &settings, test)?;
    let method = match action.as_str() {
        "test" if kind == "webdav" => Method::OPTIONS,
        "test" | "info" => Method::HEAD,
        "upload" => Method::PUT,
        "download" => Method::GET,
        _ => return Err("未知同步操作".into()),
    };
    let before = if method == Method::GET {
        state::inspect(|db| Ok(state::bytes(db)))?
    } else {
        vec![]
    };
    let body = if method == Method::PUT { export()? } else { vec![] };
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(45))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| "无法初始化连接")?;
    let mut request = client.request(method.clone(), url.clone());
    if let Some(creds) = credentials {
        let mut headers = HeaderMap::new();
        sign_request(
            method.as_str(),
            &url,
            &mut headers,
            &sha256_hex(&body),
            &creds,
            chrono::Utc::now(),
        );
        request = request.headers(headers);
    } else {
        request = request.basic_auth(key(&settings, "user")?, Some(key(&settings, "secret")?));
    }
    if body.len() > 32 << 20 {
        return Err("配置超过传输上限 32 MiB".into());
    }
    if method == Method::PUT {
        request = request.header("content-type", "application/json").body(body)
    }
    let mut response = request.send().await.map_err(|_| "连接存储服务失败")?;
    if !response.status().is_success() {
        return Err(format!("存储服务返回 HTTP {}", response.status()));
    }
    if method != Method::GET {
        return Ok(json!({"modified":response.headers().get("last-modified").and_then(|v|v.to_str().ok())}));
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| "下载中断")? {
        if bytes.len() + chunk.len() > 32 << 20 {
            return Err("文件超过 32 MiB".into());
        }
        bytes.extend_from_slice(&chunk);
    }
    import(&bytes, &before)
}
