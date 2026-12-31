use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{collections::BTreeMap, fs, io::BufRead, path::{Path, PathBuf}, sync::Mutex};
use walkdir::WalkDir;

// Counts are disjoint: uncached input, cache read, cache write, output.
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct UsageRecord {
    pub id: String, pub source_id: String, pub source_label: String,
    pub date: String, pub client: String, pub model: String, pub project: String, pub usage: [i64; 4],
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub timestamp: Option<i64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SourceInfo {
    pub id: String, pub label: String, pub updated_at: String,
    pub roots: Vec<String>, pub files: usize, pub warnings: Vec<String>,
    pub historical_summaries: Vec<Value>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Snapshot {
    records: Vec<UsageRecord>, warnings: Vec<String>, sources: Vec<SourceInfo>,
    overrides: Value, scanned_at: String, timezone: String,
}

#[derive(Default, Serialize, Deserialize)]
struct LocalCache { #[serde(default)] parser_version: u32, timezone: String, home: String, files: BTreeMap<String, CachedFile> }
#[derive(Serialize, Deserialize)]
pub(super) struct CachedFile {
    pub fingerprint: (u64, u128),
    pub records: Vec<UsageRecord>,
    pub warnings: Vec<String>,
}

pub(super) fn fingerprint(meta: &fs::Metadata) -> (u64, u128) {
    let modified = meta.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok());
    (meta.len(), modified.map(|t| t.as_millis()).unwrap_or(0))
}

// Only a successful parse replaces
// a fingerprint, including when a log is unavailable during a parser upgrade.
impl CachedFile {
    pub fn matches(&self, value: (u64, u128)) -> bool {
        value.1 != 0 && self.fingerprint == value
    }
}

pub(super) fn reindex(files: &mut BTreeMap<String, CachedFile>, timezone: &str) {
    for file in files.values_mut() {
        file.fingerprint.1 = 0;
        for row in &mut file.records {
            if let Some(time) = row.timestamp.and_then(DateTime::<Utc>::from_timestamp_millis) {
                row.date = crate::tokenvane::date::date_key_in_timezone(time, timezone);
            }
        }
    }
}

static READING: Mutex<()> = Mutex::new(());

fn directory(_app: &tauri::AppHandle) -> Result<PathBuf, String> {
    #[cfg(feature = "e2e")]
    if let Some(path) = std::env::var_os("CODEX_USAGE_TEST_DATA_DIR") { return Ok(path.into()); }
    Ok(crate::tokenvane::workspace_sources::data_root())
}

fn count(value: &Value, key: &str) -> i64 { value.get(key).and_then(Value::as_i64).unwrap_or(0).max(0) }
fn counts(value: &Value) -> [i64; 4] {
    ["input_tokens", "cached_input_tokens", "cache_write_input_tokens", "output_tokens"].map(|key| count(value, key))
}

// Match the remote collector's Codex IDs, including reset cycles and cumulative
// balances. Read token metadata only; never save prompts, answers or credentials.
fn local_file(path: &Path, timezone: &str) -> Result<(Vec<UsageRecord>, Vec<String>), String> {
    let mut reader = crate::tokenvane::session_file::open_session_file(path).map_err(|error| error.to_string())?;
    let mut line = String::new();
    let mut records = vec![];
    let mut warnings = vec![];
    let mut session = path.file_name().unwrap_or_default().to_string_lossy().trim_end_matches(".zst").trim_end_matches(".jsonl").to_string();
    let mut model = "unknown".to_string();
    let mut project = "Unknown".to_string();
    let mut previous: Option<[i64; 4]> = None;
    let mut cycle = 0;
    let mut index = 0;
    loop {
        line.clear();
        if reader.read_line(&mut line).map_err(|error| error.to_string())? == 0 { break; }
        index += 1;
        if !["\"token_count\"", "\"session_meta\"", "\"turn_context\""].iter().any(|key| line.contains(key)) { continue; }
        let row: Value = match serde_json::from_str(&line) {
            Ok(row) => row,
            Err(_) => { if line.ends_with('\n') { warnings.push(format!("第 {index} 行统计元数据无效")); } continue; }
        };
        let payload = &row["payload"];
        let kind = row["type"].as_str().unwrap_or_default();
        if kind == "session_meta" || kind == "turn_context" {
            if kind == "session_meta" { if let Some(id) = payload["id"].as_str() { session = id.into(); } }
            if let Some(value) = payload["model"].as_str() { model = value.into(); }
            if let Some(value) = payload["cwd"].as_str() { project = value.into(); }
            continue;
        }
        if kind != "event_msg" || payload["type"] != "token_count" { continue; }
        let timestamp = row["timestamp"].as_str().unwrap_or_default();
        let time = match DateTime::parse_from_rfc3339(timestamp) { Ok(time) => time.with_timezone(&Utc), Err(_) => { warnings.push(format!("第 {index} 行缺少有效日期")); continue; } };
        let info = &payload["info"];
        if let Some(value) = info["model"].as_str().or_else(|| payload["model"].as_str()) { model = value.into(); }
        let total = info.get("total_token_usage").filter(|value| value.is_object());
        let last = info.get("last_token_usage").filter(|value| value.is_object());
        let (id, raw) = if let Some(total) = total {
            let now = counts(total);
            if previous == Some(now) { continue; }
            if previous.is_some_and(|prior| now.iter().zip(prior).any(|(a, b)| *a < b)) { cycle += 1; previous = None; }
            let delta = std::array::from_fn(|i| (now[i] - previous.unwrap_or_default()[i]).max(0));
            let raw = if previous.is_none() { last.map(counts).unwrap_or(delta) } else { delta };
            previous = Some(now);
            (format!("codex:{session}:{cycle}:{}", now.map(|value| value.to_string()).join(",")), raw)
        } else if let Some(last) = last { (format!("codex:{session}:{timestamp}"), counts(last)) } else { continue; };
        let [input, cached, written, output] = raw;
        if raw.iter().any(|value| *value > 1_000_000_000_000) { warnings.push(format!("第 {index} 行 Token 计数超出范围，未计入")); continue; }
        if cached + written > input { warnings.push(format!("第 {index} 行缓存计数大于输入，未计入")); continue; }
        let usage = [input - cached - written, cached, written, output];
        if usage.iter().all(|value| *value == 0) { continue; }
        records.push(UsageRecord { id, source_id: "codex-local".into(), source_label: "本机 Codex".into(), date: crate::tokenvane::date::date_key_in_timezone(time, timezone), timestamp: Some(time.timestamp_millis()), client: "codex".into(), model: model.clone(), project: project.clone(), usage });
    }
    Ok((records, warnings))
}

fn local_records(root: &Path, timezone: &str) -> Result<(Vec<UsageRecord>, Vec<String>), String> {
    let path = root.join("estimate-local-v1.json");
    let mut warnings = vec![];
    let mut cache: LocalCache = match fs::read(&path) {
        Ok(bytes) => serde_json::from_slice(&bytes).unwrap_or_else(|_| {
            warnings.push("Codex 统计缓存损坏，重新读取原日志".into());
            LocalCache::default()
        }),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => LocalCache::default(),
        Err(error) => return Err(format!("Codex 统计缓存读取失败：{error}")),
    };
    let home = crate::tokenvane::workspace_sources::path("codex",crate::tokenvane::scanner::default_codex_home());
    let home_key = home.to_string_lossy().into_owned();
    if cache.home != home_key { cache = LocalCache { home: home_key, ..Default::default() }; }
    let mut dirty = cache.timezone != timezone || cache.parser_version != 2;
    if dirty {
        reindex(&mut cache.files, timezone);
        cache.timezone = timezone.into();
        cache.parser_version = 2;
    }
    if !home.exists() { warnings.push("本机 Codex 目录不存在".into()); }
    for folder in [home.join("sessions"), home.join("archived_sessions")] {
        if !folder.exists() { continue; }
        for entry in WalkDir::new(&folder).follow_links(false) {
            let entry = match entry { Ok(entry) => entry, Err(error) => { warnings.push(format!("本机 Codex：{error}")); continue; } };
            if !entry.file_type().is_file() || !crate::tokenvane::session_file::is_session_file(entry.path()) { continue; }
            let key = entry.path().to_string_lossy().into_owned();
            let value = match entry.metadata() {
                Ok(meta) => fingerprint(&meta),
                Err(error) => { warnings.push(format!("{key}：{error}，沿用此前统计")); continue; }
            };
            if cache.files.get(&key).is_some_and(|file| file.matches(value)) { continue; }
            match local_file(entry.path(), timezone) {
                Ok((records, warnings)) => { dirty = true; cache.files.insert(key, CachedFile { fingerprint: value, records, warnings }); }
                Err(error) => warnings.push(format!("{key}：{error}；保留上次统计")),
            }
        }
    }
    // Keep the last valid records for temporarily unavailable or removed logs,
    // matching remote snapshot retention. No historical files are deleted.
    if dirty { crate::tokenvane::remote_usage::save_json(&path, &cache)?; }
    let mut records = Vec::with_capacity(cache.files.values().map(|f| f.records.len()).sum());
    for (path, file) in cache.files {
        records.extend(file.records);
        warnings.extend(file.warnings.iter().map(|warning| format!("{path}：{warning}")));
        if !Path::new(&path).exists() { warnings.push(format!("{path}：原日志已不可见，沿用此前统计")); }
    }
    Ok((records, warnings))
}

#[tauri::command]
pub(crate) async fn fetch_unified_usage(app: tauri::AppHandle) -> Result<Snapshot, String> {
    let root = directory(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = READING.lock().map_err(|error| error.to_string())?;
        let timezone = crate::tokenvane::date::resolve_app_timezone();
        let now = Utc::now().to_rfc3339();
        let (mut records, mut warnings) = local_records(&root, &timezone)?;
        let mut sources = vec![SourceInfo { id: "codex-local".into(), label: "本机 Codex".into(), updated_at: now.clone(), roots: vec![crate::tokenvane::workspace_sources::path("codex",crate::tokenvane::scanner::default_codex_home()).to_string_lossy().into_owned()], files: 0, warnings: warnings.clone(), historical_summaries: vec![] }];
        match crate::tokenvane::remote_usage::estimate_records(&app) {
            Ok((remote, errors, info)) => { records.extend(remote); warnings.extend(errors); sources.extend(info); }
            Err(error) => warnings.push(format!("服务器快照读取失败：{error}")),
        }
        let (antigravity, errors, info) = crate::tokenvane::antigravity_usage::estimate_records();
        records.extend(antigravity); warnings.extend(errors); sources.push(info);
        let (deepseek, errors, info) = crate::tokenvane::deepseek_usage::estimate_records(&root, &timezone);
        records.extend(deepseek); warnings.extend(errors); sources.push(info);
        let (claude,errors,info)=crate::tokenvane::claude_usage::estimate_records(&root,&timezone);
        records.extend(claude);warnings.extend(errors);sources.push(info);
        let (api,errors,info)=crate::tokenvane::workspace_sources::api_records(&timezone);
        records.extend(api);warnings.extend(errors);sources.push(info);
        let overrides = match fs::read(root.join("estimate-rates-v1.json")) {
            Ok(bytes) => serde_json::from_slice(&bytes).map_err(|_| "自定义价格文件损坏，未使用默认值覆盖")?,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => serde_json::json!({}),
            Err(error) => return Err(error.to_string()),
        };
        validate_rates(&overrides).map_err(|error| format!("自定义价格配置无效：{error}"))?;
        Ok(Snapshot { records, warnings, sources, overrides, scanned_at: now, timezone })
    }).await.map_err(|error| error.to_string())?
}

fn validate_rates(overrides: &Value) -> Result<(), String> {
    let map = overrides.as_object().ok_or("价格配置必须是对象")?;
    if map.len() > 1000 { return Err("最多保存 1000 组价格".into()); }
    for (key, rate) in map {
        if key.len() > 1024 { return Err("价格键过长".into()); }
        let rates = rate["rates"].as_array().filter(|rates| rates.len() == 4).ok_or("须提供四项单价")?;
        if rates.iter().any(|value| !value.is_null() && !value.as_f64().is_some_and(|value| value.is_finite() && (0.0..=1_000_000.0).contains(&value))) { return Err("单价必须为空或非负有限数值".into()); }
        if rate["note"].as_str().is_none_or(|value| value.len() > 1000) { return Err("须填写价格备注，最多 1000 字节".into()); }
    }
    Ok(())
}

#[tauri::command]
pub(crate) async fn save_estimate_rates(app: tauri::AppHandle, overrides: Value) -> Result<(), String> {
    let root = directory(&app)?;
    validate_rates(&overrides)?;
    tauri::async_runtime::spawn_blocking(move || crate::tokenvane::remote_usage::save_json(&root.join("estimate-rates-v1.json"), &overrides)).await.map_err(|error| error.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn retained_history_survives_timezone_change_and_retry() {
        let row = UsageRecord {
            id: "response:1".into(), source_id: "codex-local".into(), source_label: "Local".into(),
            date: "2026-11-30".into(), client: "codex".into(), model: "unknown".into(),
            project: "/test".into(), usage: [10, 20, 0, 30],
            timestamp: Some(DateTime::parse_from_rfc3339("2026-11-30T23:30:00Z").unwrap().timestamp_millis()),
        };
        let legacy = UsageRecord { id: "response:2".into(), timestamp: None, ..row.clone() };
        let file = CachedFile { fingerprint: (128, 99), records: vec![row, legacy], warnings: vec![] };
        assert!(file.matches((128, 99)));
        assert!(!file.matches((129, 99)));
        let mut files = BTreeMap::from([("offline".into(), file)]);
        reindex(&mut files, "Asia/Shanghai");
        let retained = &files["offline"];
        assert_eq!(retained.records[0].date, "2026-12-01");
        assert_eq!(retained.records[1].date, "2026-11-30");
        assert!(!retained.matches((128, 99)));
        assert!(!retained.matches((128, 0)));
    }
}
