use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{collections::BTreeMap, fs, io::{BufRead, BufReader}, path::{Path, PathBuf}};
use walkdir::WalkDir;
use crate::tokenvane::unified_usage::{SourceInfo, UsageRecord};

#[derive(Default, Serialize, Deserialize)]
struct Cache { version: u32, timezone: String, home: String, files: BTreeMap<String, CachedFile> }
#[derive(Serialize, Deserialize)]
struct CachedFile { fingerprint: (u64, u128), records: Vec<UsageRecord>, warnings: Vec<String> }

pub(crate) fn home() -> PathBuf {
    #[cfg(feature = "e2e")]
    if let Some(path) = std::env::var_os("CODEX_USAGE_DEEPSEEK_TEST_ROOT") { return crate::tokenvane::workspace_sources::path("deepseek",path.into()); }
    crate::tokenvane::workspace_sources::path("deepseek",std::env::var_os("DSH_HOME").map(PathBuf::from).unwrap_or_else(||dirs::home_dir().unwrap_or_default().join(".dsh")))
}

fn open(path: &Path) -> Result<Box<dyn BufRead>, String> {
    let file = fs::File::open(path).map_err(|error| error.to_string())?;
    if path.extension().is_some_and(|ext| ext == "zstd" || ext == "zst") {
        // Decoder reads every concatenated frame by default. DSH appends many
        // independent frames; decoding only the first yields a session header.
        Ok(Box::new(BufReader::new(zstd::stream::read::Decoder::new(file).map_err(|error| error.to_string())?)))
    } else { Ok(Box::new(BufReader::new(file))) }
}

fn merge(records: &mut BTreeMap<String, UsageRecord>, record: UsageRecord) {
    if let Some(previous) = records.get_mut(&record.id) {
        previous.usage = std::array::from_fn(|i| previous.usage[i].max(record.usage[i]));
        previous.timestamp = previous.timestamp.into_iter().chain(record.timestamp).min();
    } else { records.insert(record.id.clone(), record); }
}

fn read_file(path: &Path, timezone: &str) -> Result<(Vec<UsageRecord>, Vec<String>), String> {
    let mut reader = open(path)?;
    let mut line = String::new();
    let mut records = BTreeMap::new();
    let mut warnings = vec![];
    let mut session = String::new();
    let mut project = "Unknown".to_string();
    let mut model = "unknown".to_string();
    let mut index = 0;
    let mut missing_usage = 0;
    loop {
        line.clear();
        match reader.read_line(&mut line) {
            Ok(0) => break,
            Ok(_) => {},
            Err(error) => { warnings.push(format!("压缩日志未完整读取：{error}；保留有效记录")); break; }
        }
        index += 1;
        let row: Value = match serde_json::from_str(&line) {
            Ok(row) => row,
            Err(_) => { warnings.push(format!("第 {index} 行无效，保留其他有效记录")); continue; }
        };
        let data = &row["data"];
        match row["type"].as_str().unwrap_or_default() {
            "session" => {
                if let Some(id) = row["id"].as_str() { session = id.into(); }
                if let Some(cwd) = row["cwd"].as_str() { project = cwd.into(); }
                continue;
            },
            "request/context" => { model = data["model"].as_str().unwrap_or("unknown").into(); continue; },
            "assistant/message" | "assistant/attempt" => {},
            _ => continue,
        }
        // data.usage is the per-request result. The same usage in stream chunks
        // describes that request again and must never be added a second time.
        let Some(usage) = data.get("usage").filter(|value| value.is_object()) else { missing_usage += 1; continue; };
        let keys = ["inputTokens", "cacheReadTokens", "cacheWriteTokens", "outputTokens"];
        let mut counts = [0; 4];
        let mut valid = true;
        for (i, key) in keys.iter().enumerate() {
            if i == 1 || i == 2 { if usage.get(*key).is_none() { continue; } }
            match usage[*key].as_i64().filter(|value| (0..=1_000_000_000_000).contains(value)) {
                Some(value) => counts[i] = value,
                None => valid = false,
            }
        }
        // DSH inputTokens already excludes cache reads and writes, verified
        // against totalTokens in local v4 logs. Do not subtract caches again.
        let sum: i64 = counts.iter().sum();
        if usage.get("totalTokens").is_some_and(|total| total.as_i64() != Some(sum)) { valid = false; }
        if !valid { warnings.push(format!("第 {index} 行 Token 字段无效或总量不一致，未计入")); continue; }
        if sum == 0 { continue; }
        let time = row["time"].as_i64().and_then(DateTime::<Utc>::from_timestamp_millis);
        let Some(time) = time else { warnings.push(format!("第 {index} 行缺少有效请求时间，未计入")); continue; };
        let identity = if let Some(id) = data["message"]["id"].as_str().filter(|id| !id.is_empty()) {
            format!("message:{id}")
        } else if !session.is_empty() && row["seq"].as_u64().is_some() {
            format!("session:{session}:seq:{}", row["seq"])
        } else { warnings.push(format!("第 {index} 行缺少可去重标识，未计入")); continue; };
        merge(&mut records, UsageRecord {
            id: format!("dsh:{identity}"), source_id: "deepseek-local".into(), source_label: "本机 DeepSeek Harness".into(),
            date: crate::tokenvane::date::date_key_in_timezone(time, timezone), timestamp: Some(time.timestamp_millis()), client: "deepseek-harness".into(), model: model.clone(), project: project.clone(), usage: counts,
        });
    }
    if missing_usage > 0 { warnings.push(format!("{missing_usage} 条助手消息或失败尝试未记录 usage，无法还原其 Token")); }
    if records.is_empty() && !warnings.is_empty() { return Err(warnings.join("；")); }
    Ok((records.into_values().collect(), warnings))
}

pub(crate) fn estimate_records(root: &Path, timezone: &str) -> (Vec<UsageRecord>, Vec<String>, SourceInfo) {
    let home = home();
    let home_key = home.to_string_lossy().into_owned();
    let folder = home.join("sessions");
    let cache_path = root.join("estimate-deepseek-v1.json");
    let mut warnings = vec![];
    let mut cache: Cache = match fs::read(&cache_path) {
        Ok(bytes) => serde_json::from_slice(&bytes).unwrap_or_else(|_| { warnings.push("DeepSeek Harness 统计缓存无效，重新读取原日志".into()); Cache::default() }),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Cache::default(),
        Err(error) => { warnings.push(format!("DeepSeek Harness 缓存读取失败：{error}")); Cache::default() },
    };
    if cache.timezone != timezone || cache.home != home_key { cache = Cache { version: 2, timezone: timezone.into(), home: home_key, ..Default::default() }; }
    if !folder.exists() { warnings.push("未找到 DeepSeek Harness 会话目录".into()); }
    for entry in WalkDir::new(&folder).follow_links(false).into_iter().filter(|_| folder.exists()) {
        let entry = match entry { Ok(entry) => entry, Err(error) => { warnings.push(error.to_string()); continue; } };
        if !entry.file_type().is_file() { continue; }
        let name = entry.file_name().to_string_lossy();
        if !["session.v4.jsonl", "session.v4.jsonl.zstd", "session.v4.jsonl.zst"].contains(&name.as_ref()) { continue; }
        let key = entry.path().to_string_lossy().into_owned();
        let meta = match entry.metadata() { Ok(meta) => meta, Err(error) => { warnings.push(format!("{key}：{error}")); continue; } };
        let fingerprint = (meta.len(), meta.modified().ok().and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok()).map(|time| time.as_millis()).unwrap_or(0));
        if cache.version == 2 && cache.files.get(&key).is_some_and(|file| file.fingerprint == fingerprint) { continue; }
        match read_file(entry.path(), timezone) {
            Ok((records, notices)) => {
                let mut merged = BTreeMap::new();
                if let Some(previous) = cache.files.get(&key) { for record in &previous.records { merge(&mut merged, record.clone()); } }
                for record in records { merge(&mut merged, record); }
                cache.files.insert(key, CachedFile { fingerprint, records: merged.into_values().collect(), warnings: notices });
            },
            Err(error) => warnings.push(format!("{key}：{error}；保留上次统计")),
        }
    }
    let mut unique = BTreeMap::new();
    for (path, file) in &cache.files {
        for record in &file.records { merge(&mut unique, record.clone()); }
        warnings.extend(file.warnings.iter().map(|warning| format!("{path}：{warning}")));
        if !Path::new(path).exists() { warnings.push(format!("{path}：原日志已不可见，沿用此前统计")); }
    }
    cache.version = 2;
    if let Err(error) = crate::tokenvane::remote_usage::save_json(&cache_path, &cache) { warnings.push(format!("DeepSeek Harness 缓存保存失败：{error}")); }
    let info = SourceInfo {
        id: "deepseek-local".into(), label: "本机 DeepSeek Harness".into(), updated_at: Utc::now().to_rfc3339(),
        roots: vec![folder.to_string_lossy().into_owned()], files: cache.files.len(), warnings: warnings.clone(), historical_summaries: vec![],
    };
    (unique.into_values().collect(), warnings, info)
}
