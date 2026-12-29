use crate::tokenvane::background_process;
use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use std::{collections::{BTreeMap, BTreeSet}, fs, io::{Read, Write}, path::{Path, PathBuf}, process::Stdio, sync::Mutex, thread, time::{Duration, Instant}};
use tauri::Manager;

const COLLECTOR: &str = include_str!("../../../scripts/remote_usage_collector.py");
const SYNC_TIMEOUT_SECS: u64 = 240;
const OUTPUT_LIMIT: u64 = 96 * 1024 * 1024;
static SYNCING: Mutex<BTreeSet<String>> = Mutex::new(BTreeSet::new());

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Source {
    id: String,
    label: String,
    host: String,
    port: u16,
    user: String,
    identity_file: String,
    project_roots: Vec<String>,
    #[serde(default)]
    extra_roots: Vec<String>,
}

#[derive(Clone, Serialize, Deserialize)]
struct Record {
    id: String,
    date: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    timestamp: Option<i64>,
    client: String,
    model: String,
    project: String,
    usage: [i64; 4],
    #[serde(default, rename = "observedCwd", skip_serializing_if = "Option::is_none")]
    observed_cwd: Option<String>,
}

#[derive(Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct FileUsage {
    fingerprint: [i64; 3],
    records: Vec<Record>,
    unmetered_requests: usize,
    incomplete_requests: usize,
    malformed_records: usize,
    partial: bool,
}

#[derive(Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Snapshot {
    version: u32,
    host: String,
    roots: Vec<String>,
    files: BTreeMap<String, FileUsage>,
    active_paths: Vec<String>,
    failed_paths: Vec<String>,
    warnings: Vec<String>,
    files_scanned: usize,
    files_reused: usize,
    elapsed_ms: u64,
    scanned_at: String,
    historical_summaries: Vec<serde_json::Value>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    source: Source,
    host_name: String,
    scanned_at: String,
    roots: Vec<String>,
    warnings: Vec<String>,
    files_scanned: usize,
    files_reused: usize,
    elapsed_ms: u64,
    rows: Vec<UsageRow>,
    historical_summaries: Vec<serde_json::Value>,
}

#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UsageRow {
    date: String,
    client: String,
    model: String,
    project: String,
    input_tokens: i64,
    cached_input_tokens: i64,
    cache_write_input_tokens: i64,
    output_tokens: i64,
    total_tokens: i64,
    requests: usize,
}

fn directory(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    #[cfg(feature = "e2e")]
    if let Some(path) = std::env::var_os("CODEX_USAGE_TEST_DATA_DIR") {
        return Ok(PathBuf::from(path).join("remote-usage-v1"));
    }
    Ok(crate::tokenvane::workspace_sources::data_root().join("remote-usage-v1"))
}

fn defaults() -> Vec<Source> { vec![] }

fn sources(root: &Path) -> Result<Vec<Source>, String> {
    match fs::read(root.join("sources.json")) {
        Ok(bytes) => serde_json::from_slice(&bytes).map_err(|_| "服务器配置无法读取".into()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(defaults()),
        Err(error) => Err(error.to_string()),
    }
}

fn validate(source: &Source) -> Result<(), String> {
    let safe = |value: &str, extra: &str| !value.is_empty() && value.len() <= 255 && !value.starts_with('-') && value.chars().all(|c| c.is_ascii_alphanumeric() || extra.contains(c));
    if !safe(&source.id, "-_") || !safe(&source.host, ".-:[]") || !safe(&source.user, "-_.") || source.port == 0 || source.label.len() > 128 {
        return Err("服务器地址、端口或用户名格式不正确".into());
    }
    if source.identity_file.contains(['\n', '\r', '\0']) || source.project_roots.iter().chain(&source.extra_roots).any(|p| !p.starts_with('/') || p.contains(['\n', '\r', '\0'])) {
        return Err("日志目录必须是服务器上的绝对路径".into());
    }
    Ok(())
}

fn read_snapshot(root: &Path, id: &str) -> Result<Snapshot, String> {
    match fs::read(root.join(format!("{id}.json"))) {
        Ok(bytes) => serde_json::from_slice(&bytes).map_err(|_| "服务器用量缓存损坏；原始日志未被修改".into()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(Snapshot::default()),
        Err(error) => Err(error.to_string()),
    }
}

pub(super) fn save_json(path: &Path, value: &impl Serialize) -> Result<(), String> {
    let temp = path.with_extension(format!("{}.tmp", uuid::Uuid::new_v4()));
    let bytes = serde_json::to_vec(value).map_err(|e| e.to_string())?;
    fs::write(&temp, bytes).map_err(|e| e.to_string())?;
    // Windows rename does not replace existing files. Preserve the last valid file
    // until the new snapshot is fully serialized and written.
    #[cfg(windows)]
    {
        use std::os::windows::ffi::OsStrExt;
        let from: Vec<u16> = temp.as_os_str().encode_wide().chain(Some(0)).collect();
        let to: Vec<u16> = path.as_os_str().encode_wide().chain(Some(0)).collect();
        use windows_sys::Win32::Storage::FileSystem::{MoveFileExW, MOVEFILE_REPLACE_EXISTING, MOVEFILE_WRITE_THROUGH};
        if unsafe { MoveFileExW(from.as_ptr(), to.as_ptr(), MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH) } == 0 {
            return Err(std::io::Error::last_os_error().to_string());
        }
    }
    #[cfg(not(windows))]
    fs::rename(temp, path).map_err(|e| e.to_string())?;
    Ok(())
}

fn aggregate(snapshot: &Snapshot) -> Vec<UsageRow> {
    let mut records = BTreeMap::<&str, Record>::new();
    for record in snapshot.files.values().flat_map(|f| &f.records) {
        if record.usage.iter().any(|v| *v < 0) { continue; }
        records.entry(&record.id).and_modify(|previous| {
            for i in 0..4 { previous.usage[i] = previous.usage[i].max(record.usage[i]); }
            if record.client == "claude-code" { previous.client = record.client.clone(); previous.project = record.project.clone(); }
            previous.date = previous.date.clone().min(record.date.clone());
        }).or_insert_with(|| record.clone());
    }
    let mut rows = BTreeMap::<(String, String, String, String), UsageRow>::new();
    for record in records.into_values() {
        let key = (record.date.clone(), record.client.clone(), record.model.clone(), record.project.clone());
        let row = rows.entry(key).or_insert_with(|| UsageRow { date: record.date, client: record.client, model: record.model, project: record.project, ..Default::default() });
        let [input, cached, written, output] = record.usage;
        row.input_tokens += input + cached + written;
        row.cached_input_tokens += cached;
        row.cache_write_input_tokens += written;
        row.output_tokens += output;
        row.total_tokens += input + cached + written + output;
        row.requests += 1;
    }
    rows.into_values().collect()
}

fn snapshot_warnings(snapshot: &Snapshot) -> Vec<String> {
    let mut warnings = snapshot.warnings.clone();
    for (path, file) in &snapshot.files {
        if file.malformed_records > 0 && !warnings.iter().any(|warning| warning.contains(path)) {
            warnings.push(format!("{path}：{} 行异常，已保留有效记录与此前快照", file.malformed_records));
        }
    }
    let unmetered: usize = snapshot.files.values().map(|file| file.unmetered_requests).sum();
    let incomplete: usize = snapshot.files.values().map(|file| file.incomplete_requests).sum();
    if unmetered > 0 { warnings.push(format!("{unmetered} 次 API 响应未返回 usage，未计入 Token 总量")); }
    if incomplete > 0 { warnings.push(format!("{incomplete} 次 API 响应流未完整结束，仅计入已返回计数")); }
    warnings
}

fn status(source: Source, snapshot: Snapshot) -> Status {
    let rows = aggregate(&snapshot);
    let warnings = snapshot_warnings(&snapshot);
    Status { source, rows, historical_summaries: snapshot.historical_summaries, host_name: snapshot.host, scanned_at: snapshot.scanned_at, roots: snapshot.roots, warnings,
        files_scanned: snapshot.files_scanned, files_reused: snapshot.files_reused, elapsed_ms: snapshot.elapsed_ms }
}

pub(crate) fn estimate_records(app: &tauri::AppHandle) -> Result<(Vec<crate::tokenvane::unified_usage::UsageRecord>, Vec<String>, Vec<crate::tokenvane::unified_usage::SourceInfo>), String> {
    let root = directory(app)?;
    let mut records = vec![];
    let mut warnings = vec![];
    let mut info = vec![];
    for source in sources(&root)? {
        validate(&source)?;
        let snapshot = match read_snapshot(&root, &source.id) {
            Ok(snapshot) => snapshot,
            Err(error) => { warnings.push(format!("{}：{error}", source.label)); continue; }
        };
        let source_warnings = snapshot_warnings(&snapshot);
        info.push(crate::tokenvane::unified_usage::SourceInfo { id: source.id.clone(), label: source.label.clone(), updated_at: snapshot.scanned_at.clone(), roots: snapshot.roots.clone(), files: snapshot.files.len(), warnings: source_warnings.clone(), historical_summaries: snapshot.historical_summaries.clone() });
        if snapshot.scanned_at.is_empty() { warnings.push(format!("{}：尚未同步", source.label)); }
        for warning in &source_warnings { warnings.push(format!("{}：{warning}", source.label)); }
        for record in snapshot.files.into_values().flat_map(|file| file.records) {
            records.push(crate::tokenvane::unified_usage::UsageRecord {
                id: record.id, source_id: source.id.clone(), source_label: source.label.clone(), date: record.date, timestamp: record.timestamp,
                client: record.client, model: record.model, project: record.project, usage: record.usage,
            });
        }
    }
    Ok((records, warnings, info))
}

fn run_ssh(root: &Path, source: &Source, previous: &Snapshot) -> Result<Snapshot, String> {
    #[cfg(feature="e2e")]
    if let Some(path)=std::env::var_os("CODEX_USAGE_REMOTE_SYNC_FIXTURE"){
        let value:serde_json::Value=serde_json::from_slice(&fs::read(path).map_err(|_|"同步测试夹具无法读取")?).map_err(|_|"同步测试夹具无效")?;
        if let Some(error)=value.get("error").and_then(|e|e.as_str()){return Err(error.into());}
        let mut snapshot:Snapshot=serde_json::from_value(value.get(&source.id).unwrap_or(&value).clone()).map_err(|_|"同步测试快照无效")?;
        snapshot.scanned_at=chrono::Utc::now().to_rfc3339();
        return Ok(snapshot);
    }
    let known: BTreeMap<_, _> = previous.files.iter().map(|(key, file)| (key, file.fingerprint)).collect();
    let config = serde_json::json!({"timezone": crate::tokenvane::date::resolve_app_timezone(), "projectRoots":source.project_roots, "extraRoots":source.extra_roots, "known":known, "compress":true, "timeoutSeconds":SYNC_TIMEOUT_SECS});
    let mut request = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::default());
    request.write_all(&serde_json::to_vec(&config).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    let encoded = STANDARD.encode(request.finish().map_err(|e| e.to_string())?);
    let script = format!("import json,base64,gzip\nCONFIG=json.loads(gzip.decompress(base64.b64decode('{encoded}')))\n{COLLECTOR}\n");
    // This file contains only the SSH executable and temporary agent socket,
    // never a passphrase, private key, or API credential.
    let transport: serde_json::Value = fs::read(root.join("transport.json")).ok().and_then(|bytes| serde_json::from_slice(&bytes).ok()).unwrap_or_default();
    let program = std::env::var_os("CODEX_USAGE_SSH_PROGRAM")
        .or_else(|| transport.get("program").and_then(|value| value.as_str()).map(Into::into))
        .unwrap_or_else(|| if cfg!(target_os="macos"){"/usr/bin/ssh".into()}else{"ssh".into()});
    if !matches!(Path::new(&program).file_name().and_then(|name| name.to_str()), Some("ssh" | "ssh.exe")) { return Err("SSH 程序路径必须指向 ssh 或 ssh.exe".into()); }
    let mut command = background_process::command(program);
    if cfg!(windows)&&transport.get("socket").is_some_and(serde_json::Value::is_null) && std::env::var_os("CODEX_USAGE_SSH_PROGRAM").is_none(){
        command.env_remove("SSH_AUTH_SOCK");
    } else if std::env::var_os("SSH_AUTH_SOCK").is_none() {
        if let Some(socket) = transport.get("socket").and_then(|value| value.as_str()) { command.env("SSH_AUTH_SOCK", socket); }
    }
    crate::tokenvane::ssh_auth::apply_agent_environment(&mut command);
    #[cfg(target_os="macos")]
    command.args(["-o","IgnoreUnknown=UseKeychain","-o","UseKeychain=yes","-o","AddKeysToAgent=yes"]);
    command.args(["-T", "-p", &source.port.to_string(), "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes", "-o", "ConnectTimeout=10", "-o", "ServerAliveInterval=15", "-o", "ServerAliveCountMax=2"]);
    if !source.identity_file.trim().is_empty() { command.args(["-i", &source.identity_file, "-o", "IdentitiesOnly=yes"]); }
    command.arg(format!("{}@{}", source.user, source.host)).arg("python3 -").stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let mut child = command.spawn().map_err(|_| "无法启动 SSH，请检查本机 OpenSSH 安装与服务器连接设置".to_string())?;
    let stdout = child.stdout.take().ok_or("SSH 输出管道不可用")?;
    let stderr = child.stderr.take().ok_or("SSH 错误管道不可用")?;
    let output = thread::spawn(move || { let mut bytes = Vec::new(); stdout.take(OUTPUT_LIMIT + 1).read_to_end(&mut bytes).map(|_| bytes) });
    let errors = thread::spawn(move || { let mut bytes = Vec::new(); stderr.take(32768).read_to_end(&mut bytes).map(|_| bytes) });
    let mut stdin = child.stdin.take().ok_or("SSH 输入管道不可用")?;
    let writer = thread::spawn(move || stdin.write_all(script.as_bytes()));
    let started = Instant::now();
    let exit = loop {
        if let Some(exit) = child.try_wait().map_err(|e| e.to_string())? { break exit; }
        if started.elapsed() > Duration::from_secs(SYNC_TIMEOUT_SECS) {
            let _ = child.kill(); let _ = child.wait();
            let _ = writer.join(); let _ = output.join(); let _ = errors.join();
            return Err("同步超过 4 分钟，已保留上次缓存。请缩小附加日志目录后重试".into());
        }
        thread::sleep(Duration::from_millis(100));
    };
    let bytes = output.join().map_err(|_| "SSH 输出读取失败")?.map_err(|e| e.to_string())?;
    let error = errors.join().map_err(|_| "SSH 错误读取失败")?.map_err(|e| e.to_string())?;
    let _ = writer.join();
    if !exit.success() {
        let error = String::from_utf8_lossy(&error);
        return Err(if error.contains("Permission denied") { "SSH 密钥未解锁或无权登录。请在数据源配置本机 SSH 密钥代理后重试".into() }
            else if error.contains("Host key verification failed") { "服务器主机密钥未验证。请先在自己的 SSH 终端核对主机指纹".into() }
            else { format!("SSH 同步失败：{}", error.chars().take(600).collect::<String>()) });
    }
    if bytes.len() as u64 > OUTPUT_LIMIT { return Err("远端用量数据超过安全读取上限，已保留缓存".into()); }
    let decoded = if bytes.starts_with(&[0x1f, 0x8b]) {
        let mut decoded = Vec::new();
        flate2::read::GzDecoder::new(bytes.as_slice()).take(OUTPUT_LIMIT + 1).read_to_end(&mut decoded).map_err(|_| "远端统计数据解压失败，已保留缓存")?;
        if decoded.len() as u64 > OUTPUT_LIMIT { return Err("远端解压数据超过读取上限，已保留缓存".into()); }
        decoded
    } else { bytes };
    let snapshot: Snapshot = serde_json::from_slice(&decoded).map_err(|_| "远端未返回有效用量数据。需要 Python 3.8 或以上版本".to_string())?;
    if snapshot.version != 1 || snapshot.scanned_at.is_empty() { return Err("远端采集器版本不匹配".into()); }
    Ok(snapshot)
}

pub(crate) fn source_ids(app:&tauri::AppHandle)->Result<Vec<String>,String>{Ok(sources(&directory(app)?)?.into_iter().map(|s|s.id).collect())}
pub(crate) fn is_syncing(id:&str)->bool{SYNCING.lock().map(|s|s.contains(id)).unwrap_or(true)}

#[tauri::command]
pub async fn fetch_remote_usage(app: tauri::AppHandle) -> Result<Vec<Status>, String> {
    let root = directory(&app)?;
    tauri::async_runtime::spawn_blocking(move || sources(&root)?.into_iter().map(|source| { validate(&source)?; let snapshot = read_snapshot(&root, &source.id)?; Ok(status(source, snapshot)) }).collect())
        .await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn save_remote_sources(app: tauri::AppHandle, sources: Vec<Source>) -> Result<(), String> {
    if sources.len() > 16 { return Err("最多配置 16 个服务器".into()); }
    let mut ids = BTreeSet::new();
    for source in &sources { validate(source)?; if !ids.insert(&source.id) { return Err("服务器标识不能重复".into()); } }
    let root = directory(&app)?;
    fs::create_dir_all(&root).map_err(|e| e.to_string())?;
    let busy = SYNCING.lock().map_err(|e| e.to_string())?;
    if !busy.is_empty() { return Err("请等待正在进行的同步结束后保存连接".into()); }
    let old = self::sources(&root)?;
    for source in &sources {
        if let Some(previous) = old.iter().find(|item| item.id == source.id) {
            if (previous.host.as_str(), previous.port, previous.user.as_str(), &previous.project_roots, &previous.extra_roots)
                != (source.host.as_str(), source.port, source.user.as_str(), &source.project_roots, &source.extra_roots) {
                let path = root.join(format!("{}.json", source.id));
                if path.exists() { fs::rename(&path, root.join(format!("{}.previous-{}.json", source.id, uuid::Uuid::new_v4()))).map_err(|e| e.to_string())?; }
            }
        }
    }
    save_json(&root.join("sources.json"), &sources)
}

#[tauri::command]
pub async fn sync_remote_usage(app: tauri::AppHandle, source_id: String) -> Result<Status, String> {
    let root = directory(&app)?;
    let source = sources(&root)?.into_iter().find(|source| source.id == source_id).ok_or("未找到服务器配置")?;
    validate(&source)?;
    if !SYNCING.lock().map_err(|e| e.to_string())?.insert(source_id.clone()) { return Err("该服务器正在同步".into()); }
    crate::tokenvane::remote_sync::record(&app,&source_id,true,None);
    let result = tauri::async_runtime::spawn_blocking(move || {
        let previous = read_snapshot(&root, &source.id)?;
        let mut next = run_ssh(&root, &source, &previous)?;
        // Missing or temporarily unreadable files retain the last successful data.
        let changes = std::mem::take(&mut next.files);
        next.files = previous.files;
        for (path, mut file) in changes {
            if file.partial {
                if let Some(previous) = next.files.get(&path) {
                    let mut merged: BTreeMap<String, Record> = previous.records.iter().cloned().map(|record| (record.id.clone(), record)).collect();
                    for record in file.records {
                        merged.entry(record.id.clone()).and_modify(|old| {
                            for index in 0..4 { old.usage[index] = old.usage[index].max(record.usage[index]); }
                            old.timestamp = old.timestamp.into_iter().chain(record.timestamp).min();
                        }).or_insert(record);
                    }
                    file.records = merged.into_values().collect();
                }
            }
            next.files.insert(path, file);
        }
        fs::create_dir_all(&root).map_err(|e| e.to_string())?;
        save_json(&root.join(format!("{}.json", source.id)), &next)?;
        Ok(status(source, next))
    }).await.map_err(|e| e.to_string()).and_then(|result| result);
    SYNCING.lock().map_err(|e| e.to_string())?.remove(&source_id);
    crate::tokenvane::remote_sync::record(&app,&source_id,false,result.as_ref().err().cloned());
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn aggregates_disjoint_cache_tokens_and_deduplicates_copies() {
        let a = Record { id: "msg1".into(), date: "2026-11-01".into(), timestamp: None, client: "api".into(), model: "claude-test".into(), project: "/project".into(), usage: [5, 100, 20, 1], observed_cwd: None };
        let mut b = a.clone(); b.client = "claude-code".into(); b.usage[3] = 30;
        let snapshot = Snapshot { files: BTreeMap::from([("a".into(), FileUsage { records:vec![a], ..Default::default() }), ("b".into(), FileUsage { records:vec![b], ..Default::default() })]), ..Default::default() };
        let rows = aggregate(&snapshot);
        assert_eq!(rows.len(), 1); assert_eq!(rows[0].total_tokens, 155);
        assert_eq!(rows[0].input_tokens, 125); assert_eq!(rows[0].requests, 1);
        assert_eq!(rows[0].client, "claude-code");
    }
    #[test]
    fn rejects_ssh_options_and_path_traversal_in_source_configuration() {
        assert!(defaults().is_empty());
        let mut source=Source{id:"server-test".into(),label:"Test".into(),host:"example.org".into(),port:22,user:"test".into(),identity_file:String::new(),project_roots:vec![],extra_roots:vec![]};
        source.id = "../cache".into(); assert!(validate(&source).is_err());
        source.id = "server-2201".into(); source.host = "-oProxyCommand=anything".into(); assert!(validate(&source).is_err());
        source.host = "example.org".into(); assert!(validate(&source).is_ok());
    }
}

#[cfg(target_os="macos")]
pub(crate) fn identity_files(app:&tauri::AppHandle)->Result<Vec<PathBuf>,String>{
    let mut result=Vec::new();
    for source in sources(&directory(app)?)?{
        let value=source.identity_file.trim();
        if value.is_empty(){continue;}
        if value.contains(['\n','\r','\0'])||!Path::new(value).is_absolute(){return Err("SSH 私钥请选择本机绝对路径".into());}
        let path=PathBuf::from(value);if !result.contains(&path){result.push(path);}
    }
    Ok(result)
}
