use chrono::{DateTime, Utc};
use rusqlite::{Connection, OpenFlags};
use serde::{Deserialize, Serialize};
use std::{collections::BTreeMap, fs, io::Read, path::{Path, PathBuf}, time::{Duration, Instant}};
use tauri::Manager;

// Field numbers verified against the descriptors shipped in Antigravity's
// language_server.exe: CortexStepMetadata, ChatModelMetadata, ModelUsageStats.
// Decode only metadata; never select step_payload or persist prompts / replies.
enum Field<'a> { Number(u64), Bytes(&'a [u8]) }
type Message<'a> = BTreeMap<u32, Vec<Field<'a>>>;

fn varint(bytes: &[u8], offset: &mut usize) -> Result<u64, String> {
    let mut value = 0u64;
    for shift in (0..70).step_by(7) {
        let byte = *bytes.get(*offset).ok_or("截断的 Protobuf 元数据")?;
        *offset += 1;
        if shift == 63 && byte > 1 { return Err("无效的 Protobuf 整数".into()); }
        value |= u64::from(byte & 127) << shift;
        if byte < 128 { return Ok(value); }
    }
    Err("无效的 Protobuf 整数".into())
}

fn message(bytes: &[u8]) -> Result<Message<'_>, String> {
    let mut fields = BTreeMap::<u32, Vec<Field<'_>>>::new();
    let mut offset = 0;
    while offset < bytes.len() {
        let tag = varint(bytes, &mut offset)?;
        if tag >> 3 == 0 || tag >> 3 > 0x1fff_ffff { return Err("无效的 Protobuf 字段".into()); }
        let field = match tag & 7 {
            0 => Field::Number(varint(bytes, &mut offset)?),
            wire @ (1 | 2 | 5) => {
                let length = if wire == 2 { usize::try_from(varint(bytes, &mut offset)?).map_err(|_| "元数据过长")? } else if wire == 1 { 8 } else { 4 };
                let end = offset.checked_add(length).ok_or("元数据过长")?;
                let value = bytes.get(offset..end).ok_or("截断的 Protobuf 元数据")?;
                offset = end;
                Field::Bytes(value)
            }
            _ => return Err("不支持的 Protobuf 编码".into()),
        };
        fields.entry((tag >> 3) as u32).or_default().push(field);
    }
    Ok(fields)
}

fn bytes<'a>(fields: &Message<'a>, key: u32) -> &'a [u8] {
    match fields.get(&key).and_then(|values| values.last()) { Some(Field::Bytes(value)) => value, _ => &[] }
}
fn number(fields: &Message<'_>, key: u32) -> u64 {
    match fields.get(&key).and_then(|values| values.last()) { Some(Field::Number(value)) => *value, _ => 0 }
}
fn text(fields: &Message<'_>, key: u32) -> String { String::from_utf8_lossy(bytes(fields, key)).into_owned() }

fn indices(fields: &Message<'_>, key: u32) -> Result<Vec<u64>, String> {
    let mut result = vec![];
    for field in fields.get(&key).into_iter().flatten() {
        match field {
            Field::Number(value) => result.push(*value),
            Field::Bytes(bytes) => {
                let mut offset = 0;
                while offset < bytes.len() { result.push(varint(bytes, &mut offset)?); }
            }
        }
    }
    Ok(result)
}

#[derive(Clone)]
struct Record { date: String, timestamp: Option<i64>, model: String, project: String, usage: [i64; 4] }

#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UsageRow {
    date: String, client: String, model: String, project: String,
    input_tokens: i64, cached_input_tokens: i64, cache_write_input_tokens: i64,
    output_tokens: i64, total_tokens: i64, requests: usize,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelQuota { label: String, model_id: String, remaining_fraction: Option<f64>, reset_time: Option<String> }

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QuotaSnapshot { checked_at: String, plan: String, models: Vec<ModelQuota> }

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UsageSnapshot {
    scanned_at: String, roots: Vec<String>, databases_found: usize, databases_read: usize,
    warnings: Vec<String>, rows: Vec<UsageRow>, quota: Option<QuotaSnapshot>,
    #[serde(skip)]
    records: Vec<crate::tokenvane::unified_usage::UsageRecord>,
}

pub(crate) fn roots() -> Vec<PathBuf> {
    #[cfg(feature = "e2e")]
    if let Some(root) = std::env::var_os("CODEX_USAGE_ANTIGRAVITY_TEST_ROOT") { return crate::tokenvane::workspace_sources::antigravity_roots(vec![root.into()]); }
    let home = crate::config::get_home_dir().join(".gemini");
    crate::tokenvane::workspace_sources::antigravity_roots(vec![home.join("antigravity"), home.join("antigravity-ide")])
}

fn cache_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    #[cfg(feature = "e2e")]
    if let Some(root) = std::env::var_os("CODEX_USAGE_TEST_DATA_DIR") { return Ok(PathBuf::from(root).join("antigravity-quota-v1.json")); }
    Ok(crate::tokenvane::workspace_sources::data_root().join("antigravity-quota-v1.json"))
}

fn usage_record(metadata: &Message<'_>, usage_key: u32, date: String, timestamp: Option<i64>, model: String, project: &str, fallback: String) -> Result<Option<(String, Record)>, String> {
    if bytes(metadata, usage_key).is_empty() { return Ok(None); }
    let usage = message(bytes(metadata, usage_key))?;
    let counts = [2, 5, 4, 3].map(|key| i64::try_from(number(&usage, key)).map_err(|_| "Token 计数超出范围"));
    let [plain, cached, written, output] = counts;
    let values = [plain?, cached?, written?, output?];
    if values.iter().all(|value| *value == 0) { return Ok(None); }
    if values.iter().any(|value| *value > 1_000_000_000_000) { return Err("Token 计数超出范围".into()); }
    if date.is_empty() { return Err("用量记录缺少时间，未猜测日期".into()); }
    let id = [11, 12, 7].into_iter().map(|key| text(&usage, key)).find(|value| !value.is_empty()).map(|value| format!("response:{value}")).unwrap_or(fallback);
    let model = if model.is_empty() { format!("model-{}", number(&usage, 1)) } else { model };
    Ok(Some((id, Record { date, timestamp, model, project: project.into(), usage: values })))
}

fn date(timestamp: &[u8], timezone: &str) -> Result<String, String> {
    Ok(timestamp_ms(timestamp)?.and_then(DateTime::from_timestamp_millis).map(|time| crate::tokenvane::date::date_key_in_timezone(time, timezone)).unwrap_or_default())
}

fn timestamp_ms(timestamp: &[u8]) -> Result<Option<i64>, String> {
    let timestamp = message(timestamp)?;
    let seconds = i64::try_from(number(&timestamp, 1)).map_err(|_| "时间无效")?;
    if seconds <= 0 { return Ok(None); }
    let time = DateTime::from_timestamp(seconds, 0).ok_or("时间无效")?;
    Ok(Some(time.timestamp_millis()))
}

fn merge(records: &mut BTreeMap<String, Record>, record: Option<(String, Record)>) {
    if let Some((id, record)) = record {
        records.entry(id).and_modify(|previous| {
            for index in 0..4 { previous.usage[index] = previous.usage[index].max(record.usage[index]); }
            if previous.model.starts_with("model-") && !record.model.starts_with("model-") { previous.model = record.model.clone(); }
            if record.date < previous.date { previous.date = record.date.clone(); }
            previous.timestamp = previous.timestamp.into_iter().chain(record.timestamp).min();
        }).or_insert(record);
    }
}

fn read_database(path: &Path, timezone: &str) -> Result<BTreeMap<String, Record>, String> {
    let connection = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX).map_err(|_| "无法只读打开会话数据库")?;
    connection.busy_timeout(Duration::from_secs(2)).map_err(|error| error.to_string())?;
    connection.execute_batch("BEGIN").map_err(|_| "会话数据库正忙")?;
    let blob: Option<Vec<u8>> = connection.query_row("SELECT data FROM trajectory_metadata_blob WHERE id = 'main'", [], |row| row.get(0)).ok();
    let trajectory = message(blob.as_deref().unwrap_or_default())?;
    let mut project = text(&trajectory, 7);
    if project.is_empty() {
        let workspace = message(bytes(&trajectory, 1))?;
        project = text(&workspace, 1);
    }
    if project.is_empty() { project = "(no workspace)".into(); }
    let mut records = BTreeMap::new();
    let mut step_dates = BTreeMap::new();
    let mut query = connection.prepare("SELECT idx, metadata FROM steps WHERE metadata IS NOT NULL ORDER BY idx").map_err(|_| "无法读取步骤元数据")?;
    let rows = query.query_map([], |row| Ok((row.get::<_, i64>(0)?, row.get::<_, Vec<u8>>(1)?))).map_err(|_| "无法读取步骤元数据")?;
    for row in rows {
        let (index, data) = row.map_err(|_| "无法读取步骤元数据")?;
        let metadata = message(&data)?;
        let date = date(bytes(&metadata, 1), timezone)?;
        let timestamp = timestamp_ms(bytes(&metadata, 1))?;
        if !date.is_empty() { step_dates.insert(index, (date.clone(), timestamp)); }
        let info = message(bytes(&metadata, 24))?;
        let model = [12, 8, 20].into_iter().map(|key| text(&info, key)).find(|value| !value.is_empty()).unwrap_or_default();
        let execution = text(&metadata, 12);
        let fallback = if execution.is_empty() { format!("{}:step:{index}", path.file_stem().unwrap_or_default().to_string_lossy()) } else { format!("execution:{execution}") };
        merge(&mut records, usage_record(&metadata, 9, date, timestamp, model, &project, fallback)?);
    }
    let mut query = connection.prepare("SELECT idx, data FROM gen_metadata ORDER BY idx").map_err(|_| "不支持的 Antigravity 数据库结构")?;
    let rows = query.query_map([], |row| Ok((row.get::<_, i64>(0)?, row.get::<_, Vec<u8>>(1)?))).map_err(|_| "无法读取生成元数据")?;
    for row in rows {
        let (index, data) = row.map_err(|_| "无法读取生成元数据")?;
        let generator = message(&data)?;
        let chat = message(bytes(&generator, 1))?;
        let start = message(bytes(&chat, 9))?;
        let mut date = date(bytes(&start, 4), timezone)?;
        let mut timestamp = timestamp_ms(bytes(&start, 4))?;
        if date.is_empty() {
            (date, timestamp) = indices(&generator, 2)?.into_iter().filter_map(|index| step_dates.get(&(index as i64))).min().cloned().unwrap_or_default();
        }
        let model = [22, 19, 21].into_iter().map(|key| text(&chat, key)).find(|value| !value.is_empty()).unwrap_or_default();
        let execution = text(&generator, 4);
        let fallback = if execution.is_empty() { format!("{}:gen:{index}", path.file_stem().unwrap_or_default().to_string_lossy()) } else { format!("execution:{execution}") };
        merge(&mut records, usage_record(&chat, 4, date, timestamp, model, &project, fallback)?);
    }
    Ok(records)
}

fn scan(quota: Option<QuotaSnapshot>) -> UsageSnapshot {
    let roots = roots();
    let timezone = crate::tokenvane::date::resolve_app_timezone();
    let mut snapshot = UsageSnapshot { scanned_at: Utc::now().to_rfc3339(), roots: roots.iter().map(|root| root.to_string_lossy().into_owned()).collect(), databases_found: 0, databases_read: 0, warnings: vec![], rows: vec![], records: vec![], quota };
    let mut records = BTreeMap::new();
    for root in &roots {
        let folder = root.join("conversations");
        if !folder.exists() { continue; }
        let entries = match fs::read_dir(&folder) { Ok(entries) => entries, Err(_) => { snapshot.warnings.push(format!("{}：无法读取", folder.display())); continue; } };
        let mut unsupported = 0;
        for entry in entries {
            let entry = match entry { Ok(entry) => entry, Err(_) => { snapshot.warnings.push("部分会话目录项无法读取".into()); continue; } };
            let path = entry.path();
            if path.extension().is_some_and(|ext| ext == "pb") { unsupported += 1; }
            if !path.extension().is_some_and(|ext| ext == "db") { continue; }
            snapshot.databases_found += 1;
            match read_database(&path, &timezone) {
                Ok(file_records) => { snapshot.databases_read += 1; for record in file_records { merge(&mut records, Some(record)); } }
                Err(error) => snapshot.warnings.push(format!("{}：{error}", path.display())),
            }
        }
        if unsupported > 0 { snapshot.warnings.push(format!("{}：{unsupported} 个旧版 .pb 会话暂未支持，未计入", folder.display())); }
    }
    let mut grouped = BTreeMap::<(String, String, String), UsageRow>::new();
    for (id, record) in records {
        snapshot.records.push(crate::tokenvane::unified_usage::UsageRecord { id, source_id: "antigravity-local".into(), source_label: "本机 Antigravity".into(), date: record.date.clone(), timestamp: record.timestamp, client: "antigravity".into(), model: record.model.clone(), project: record.project.clone(), usage: record.usage });
        let row = grouped.entry((record.date.clone(), record.model.clone(), record.project.clone())).or_insert_with(|| UsageRow { date: record.date, model: record.model, project: record.project, client: "antigravity".into(), ..Default::default() });
        let [plain, cached, written, output] = record.usage;
        row.input_tokens += plain + cached + written;
        row.cached_input_tokens += cached; row.cache_write_input_tokens += written;
        row.output_tokens += output; row.total_tokens += plain + cached + written + output; row.requests += 1;
    }
    snapshot.rows = grouped.into_values().collect();
    snapshot
}

pub(crate) fn estimate_records() -> (Vec<crate::tokenvane::unified_usage::UsageRecord>, Vec<String>, crate::tokenvane::unified_usage::SourceInfo) {
    let snapshot = scan(None);
    let info = crate::tokenvane::unified_usage::SourceInfo { id: "antigravity-local".into(), label: "本机 Antigravity".into(), updated_at: snapshot.scanned_at, roots: snapshot.roots, files: snapshot.databases_read, warnings: snapshot.warnings.clone(), historical_summaries: vec![] };
    (snapshot.records, snapshot.warnings, info)
}

fn parse_quota(value: &serde_json::Value) -> Result<QuotaSnapshot, String> {
    let status = value.get("userStatus").ok_or("Antigravity 未返回账户状态，请确认已登录")?;
    let configs = status.pointer("/cascadeModelConfigData/clientModelConfigs").and_then(|value| value.as_array()).ok_or("账户状态中没有模型额度信息")?;
    let models = configs.iter().filter_map(|config| {
        let label = config.get("label")?.as_str()?.to_owned();
        let fraction = config.pointer("/quotaInfo/remainingFraction").and_then(|value| value.as_f64()).filter(|value| value.is_finite() && (0.0..=1.0).contains(value));
        let reset = config.pointer("/quotaInfo/resetTime").and_then(|value| value.as_str()).filter(|value| DateTime::parse_from_rfc3339(value).is_ok()).map(str::to_owned);
        // Proto JSON omits a scalar's default zero. An empty quotaInfo carries
        // no evidence of a measured fraction: keep it unknown, never invent 100%.
        let fraction = fraction.or_else(|| if reset.is_some() && config.pointer("/quotaInfo/remainingFraction").is_none() { Some(0.0) } else { None });
        Some(ModelQuota { label, model_id: config.get("modelId").and_then(|value| value.as_str()).unwrap_or_default().into(), remaining_fraction: fraction, reset_time: reset })
    }).collect::<Vec<_>>();
    if models.is_empty() { return Err("账户状态中没有模型额度信息".into()); }
    let plan = status.pointer("/planStatus/planInfo/planName").or_else(|| status.pointer("/userTier/name")).and_then(|value| value.as_str()).unwrap_or_default().into();
    Ok(QuotaSnapshot { checked_at: Utc::now().to_rfc3339(), plan, models })
}

/// One local Antigravity instance. Never forward its CSRF header through a
/// proxy/redirect or log response bodies (GetUserStatus includes identity data).
pub(crate) struct LocalHub<'a> {
    client: &'a reqwest::blocking::Client,
    port: u16,
    token: &'a str,
    deadline: Instant,
}

impl LocalHub<'_> {
    fn read(&self, method: &str) -> Option<serde_json::Value> {
        const LIMIT: u64 = 4 * 1024 * 1024;
        let remaining = self.deadline.checked_duration_since(Instant::now())?;
        let response = self.client
            .post(format!("http://127.0.0.1:{}/exa.language_server_pb.LanguageServerService/{method}", self.port))
            .timeout(remaining.min(Duration::from_secs(8)))
            .header("x-codeium-csrf-token", self.token)
            .json(&serde_json::json!({}))
            .send().ok()?;
        if !response.status().is_success() { return None; }
        let mut bytes = vec![];
        response.take(LIMIT + 1).read_to_end(&mut bytes).ok()?;
        if bytes.len() as u64 > LIMIT { return None; }
        serde_json::from_slice(&bytes).ok()
    }

    pub(crate) fn status(&self) -> Option<serde_json::Value> {
        self.read("GetUserStatus")
    }

    pub(crate) fn quota_summary(&self) -> Option<serde_json::Value> {
        self.read("RetrieveUserQuotaSummary")
    }
}

pub(crate) fn query_local_hub<T>(
    roots: Vec<PathBuf>,
    query: impl Fn(&LocalHub<'_>) -> Option<T>,
) -> Option<T> {
    let client = reqwest::blocking::Client::builder()
        .no_proxy()
        .redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_millis(350))
        .build().ok()?;
    let mut daemons = vec![];
    for root in roots {
        if let Ok(entries) = fs::read_dir(root.join("daemon")) {
            for entry in entries.flatten() {
                if entry.file_name().to_string_lossy().starts_with("hub_") && entry.path().extension().is_some_and(|ext| ext == "json") { daemons.push(entry.path()); }
            }
        }
    }
    daemons.sort_by_key(|path| std::cmp::Reverse(fs::metadata(path).and_then(|meta| meta.modified()).ok()));
    let deadline = Instant::now() + Duration::from_secs(18);
    for path in daemons.into_iter().take(12) {
        if Instant::now() >= deadline { break; }
        let metadata = match fs::read(&path) { Ok(bytes) if bytes.len() < 16384 => bytes, _ => continue };
        let daemon: serde_json::Value = match serde_json::from_slice(&metadata) { Ok(value) => value, Err(_) => continue };
        let port = match daemon.get("httpPort").and_then(|value| value.as_u64()).and_then(|value| u16::try_from(value).ok()).filter(|value| *value > 0) { Some(port) => port, None => continue };
        let token = match daemon.get("csrfToken").and_then(|value| value.as_str()).filter(|value| !value.is_empty() && value.len() < 1024) { Some(token) => token, None => continue };
        if let Some(result) = query(&LocalHub { client: &client, port, token, deadline }) {
            return Some(result);
        }
    }
    None
}

fn query_quota() -> Result<QuotaSnapshot, String> {
    query_local_hub(roots(), |hub| Some(parse_quota(&hub.status()?)))
        .unwrap_or_else(|| Err("无法读取 Antigravity 额度。请先打开并登录 Antigravity，然后重试，历史用量仍可查看".into()))
}

#[tauri::command]
pub async fn fetch_antigravity_usage(app: tauri::AppHandle) -> Result<UsageSnapshot, String> {
    let cache = cache_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let quota = fs::read(cache).ok().and_then(|bytes| serde_json::from_slice(&bytes).ok());
        scan(quota)
    }).await.map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn refresh_antigravity_quota(app: tauri::AppHandle) -> Result<QuotaSnapshot, String> {
    let path = cache_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let quota = query_quota()?;
        if let Some(parent) = path.parent() { fs::create_dir_all(parent).map_err(|error| error.to_string())?; }
        crate::tokenvane::remote_usage::save_json(&path, &quota)?;
        Ok(quota)
    }).await.map_err(|error| error.to_string())?
}
