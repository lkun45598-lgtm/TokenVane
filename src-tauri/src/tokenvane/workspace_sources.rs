use std::{fs, path::{Path, PathBuf}};
use serde::{Deserialize, Serialize};


#[derive(Default, Serialize, Deserialize)]
#[serde(rename_all="camelCase", default)]
pub struct LocalSources {
    pub codex_home: String,
    pub claude_homes: Vec<String>,
    pub antigravity_homes: Vec<String>,
    pub deepseek_home: String,
    pub api_roots: Vec<String>,
}

pub fn data_root() -> PathBuf {
    #[cfg(feature="e2e")]
    if let Some(path)=std::env::var_os("CODEX_USAGE_TEST_DATA_DIR") { return path.into(); }
    crate::config::get_app_config_dir().join("usage")
}

pub fn load() -> Result<LocalSources,String> {
    match fs::read(data_root().join("workspace-sources-v1.json")) {
        Ok(bytes)=>serde_json::from_slice(&bytes).map_err(|_|"本机数据源配置损坏，请在数据源页检查配置".into()),
        Err(e) if e.kind()==std::io::ErrorKind::NotFound=>Ok(LocalSources::default()),
        Err(_)=>Err("无法读取本机数据源配置".into()),
    }
}

pub fn path(key:&str, fallback:PathBuf) -> PathBuf {
    let config=load().unwrap_or_default();
    let value=match key { "codex"=>config.codex_home,"deepseek"=>config.deepseek_home,_=>String::new() };
    if value.is_empty(){fallback}else{value.into()}
}

pub fn antigravity_roots(fallback:Vec<PathBuf>) -> Vec<PathBuf> {
    let config=load().unwrap_or_default();
    if config.antigravity_homes.is_empty(){fallback}else{config.antigravity_homes.into_iter().map(Into::into).collect()}
}

#[tauri::command]
pub fn get_workspace_sources() -> Result<serde_json::Value,String> {
    let config=load()?;
    let codex=path("codex",crate::tokenvane::scanner::default_codex_home());
    let deepseek=crate::tokenvane::deepseek_usage::home();
    let anti=crate::tokenvane::antigravity_usage::roots();
    let mut detected=vec![serde_json::json!({"id":"codex","label":"Codex","paths":[codex],"found":codex.join("sessions").is_dir()||codex.join("archived_sessions").is_dir()}),serde_json::json!({"id":"deepseek","label":"DeepSeek Harness","paths":[deepseek],"found":deepseek.join("sessions").is_dir()})];
    detected.push(serde_json::json!({"id":"antigravity","label":"Antigravity","found":anti.iter().any(|p|p.join("conversations").is_dir()),"paths":anti}));
    let claude=crate::tokenvane::claude_usage::homes();
    detected.push(serde_json::json!({"id":"claude-code","label":"Claude Code","found":claude.iter().any(|p|p.join("projects").is_dir()),"paths":claude}));
    let ssh=crate::tokenvane::background_process::command("ssh").arg("-V").output().map(|o|o.status.success()).unwrap_or(false);
    Ok(serde_json::json!({"config":config,"detected":detected,"sshAvailable":ssh}))
}

#[tauri::command]
pub fn save_workspace_sources(config:LocalSources) -> Result<(),String> {
    let paths=std::iter::once(&config.codex_home).chain(std::iter::once(&config.deepseek_home)).chain(config.claude_homes.iter()).chain(config.antigravity_homes.iter()).chain(config.api_roots.iter());
    for p in paths.filter(|p|!p.is_empty()) { if !Path::new(p).is_absolute()||p.contains(['\n','\r','\0']) {return Err("请选择本机绝对目录".into());} }
    let root=data_root();fs::create_dir_all(&root).map_err(|e|e.to_string())?;
    crate::tokenvane::remote_usage::save_json(&root.join("workspace-sources-v1.json"),&config)
}

pub fn api_records(timezone:&str)->(Vec<crate::tokenvane::unified_usage::UsageRecord>,Vec<String>,crate::tokenvane::unified_usage::SourceInfo) {
    let mut rows=vec![];let mut warnings=vec![];let mut files=0;
    let config=load().unwrap_or_default();
    let roots=if config.api_roots.is_empty(){vec![dirs::home_dir().unwrap_or_default().join(".local/share/codex-usage/api").to_string_lossy().into_owned()]}else{config.api_roots};
    for root in &roots {
        if !Path::new(root).is_dir(){continue;}
        for entry in walkdir::WalkDir::new(root).follow_links(false) {
            let entry=match entry{Ok(e)=>e,Err(_)=>{warnings.push(format!("{root}：部分 API 日志不可读"));continue;}};
            if !entry.file_type().is_file()||entry.path().extension().is_none_or(|e|e!="jsonl"){continue;}
            files+=1;
            let content=match fs::read_to_string(entry.path()){Ok(s)=>s,Err(_)=>{warnings.push(format!("{}：API 日志无法读取",entry.path().display()));continue;}};
            for (index,line) in content.lines().enumerate(){
                if line.trim().is_empty(){continue;}
                let record=serde_json::from_str::<serde_json::Value>(line).ok().and_then(|v|{
                    if v["type"]!="usage_record"{return None;}
                    let time=chrono::DateTime::parse_from_rfc3339(v["timestamp"].as_str()?).ok()?.with_timezone(&chrono::Utc);
                    let keys=["input_tokens","cache_read_input_tokens","cache_creation_input_tokens","output_tokens"];
                    let mut usage=[0i64;4];for(i,key)in keys.iter().enumerate(){usage[i]=v["usage"][key].as_i64().filter(|n|(0..=1_000_000_000_000).contains(n))?;}
                    let id=v["response_id"].as_str()?.to_owned();
                    Some(crate::tokenvane::unified_usage::UsageRecord{id:format!("response:{id}"),source_id:"api-local".into(),source_label:"本机 API 日志".into(),date:crate::tokenvane::date::date_key_in_timezone(time,timezone),timestamp:Some(time.timestamp_millis()),client:"api".into(),model:v["model"].as_str().unwrap_or("unknown").into(),project:v["project"].as_str().unwrap_or("Unknown").into(),usage})
                });
                if let Some(record)=record{rows.push(record);}else{warnings.push(format!("{}:{}：无法计量的 API 记录",entry.path().display(),index+1));}
            }
        }
    }
    // Keep verified records when a proxy log is rotated, removed or partly damaged.
    // A changed source directory starts a separate cache scope.
    let cache=data_root().join("workspace-api-cache-v1.json");
    let old=fs::read(&cache).ok().and_then(|b|serde_json::from_slice::<serde_json::Value>(&b).ok());
    let mut merged=std::collections::BTreeMap::<(String,String),crate::tokenvane::unified_usage::UsageRecord>::new();
    if let Some(old)=old.filter(|v|v["roots"]==serde_json::json!(roots)&&v["timezone"]==timezone){
        if let Ok(previous)=serde_json::from_value::<Vec<crate::tokenvane::unified_usage::UsageRecord>>(old["records"].clone()){
            for row in previous{merged.insert((row.id.clone(),row.model.clone()),row);}
        }
    }
    for row in rows{
        merged.entry((row.id.clone(),row.model.clone())).and_modify(|old|{
            for i in 0..4{old.usage[i]=old.usage[i].max(row.usage[i]);}
            old.timestamp=old.timestamp.into_iter().chain(row.timestamp).min();
            if row.date<old.date{old.date=row.date.clone();}
        }).or_insert(row);
    }
    let rows=merged.into_values().collect::<Vec<_>>();
    if let Err(_)=crate::tokenvane::remote_usage::save_json(&cache,&serde_json::json!({"version":1,"timezone":timezone,"roots":roots,"records":rows})){warnings.push("本机 API 用量缓存保存失败".into());}
    let info=crate::tokenvane::unified_usage::SourceInfo{id:"api-local".into(),label:"本机 API 日志".into(),updated_at:chrono::Utc::now().to_rfc3339(),roots,files,warnings:warnings.clone(),historical_summaries:vec![]};
    (rows,warnings,info)
}
