use chrono::{DateTime,Utc};
use serde::{Deserialize,Serialize};
use serde_json::Value;
use std::{collections::{BTreeMap,BTreeSet},fs,io::{BufRead,BufReader},path::{Path,PathBuf}};
use crate::tokenvane::unified_usage::{fingerprint, reindex, CachedFile, SourceInfo, UsageRecord};

pub(crate) fn default_home()->PathBuf{
    #[cfg(feature="e2e")]
    if let Some(path)=std::env::var_os("CODEX_USAGE_CLAUDE_TEST_ROOT"){return path.into();}
    std::env::var_os("CLAUDE_CONFIG_DIR").map(PathBuf::from).unwrap_or_else(||crate::config::get_home_dir().join(".claude"))
}

pub(crate) fn active_homes()->Vec<PathBuf>{
    let config=crate::tokenvane::workspace_sources::load().unwrap_or_default();
    if config.claude_homes.is_empty(){vec![default_home()]}else{config.claude_homes.into_iter().map(PathBuf::from).collect()}
}

pub(crate) fn homes()->Vec<PathBuf>{
    let mut result=active_homes();
    let isolated=cfg!(feature="e2e")&&std::env::var_os("CODEX_USAGE_CLAUDE_TEST_ROOT").is_some();
    if !isolated{
        let home=crate::config::get_home_dir();
        result.extend([home.join(".claude"),home.join(".config/claude")]);
        if let Ok(entries)=fs::read_dir(&home){
            for entry in entries.flatten(){
                let name=entry.file_name().to_string_lossy().into_owned();
                if [".claude.",".claude_",".claude-"].iter().any(|prefix|name.starts_with(prefix))&&entry.path().join("projects").is_dir(){result.push(entry.path());}
            }
        }
    }
    let mut seen=BTreeSet::new();
    result.retain(|p|seen.insert(fs::canonicalize(p).unwrap_or_else(|_|p.clone())));
    result
}

#[derive(Default,Serialize,Deserialize)]
struct Cache{version:u32,timezone:String,homes:Vec<String>,files:BTreeMap<String,CachedFile>,#[serde(default)] historical:BTreeMap<String,Vec<Value>>}

fn count(value:Option<&Value>)->Result<i64,String>{
    match value{None=>Ok(0),Some(v)=>v.as_i64().filter(|n|(0..=1_000_000_000_000).contains(n)).ok_or_else(||"Token 字段不是有效非负整数".into())}
}
fn counters(usage:&Value)->Result<[i64;4],String>{
    if usage.get("prompt_tokens").is_some(){
        let cached=count(usage.pointer("/prompt_tokens_details/cached_tokens"))?;
        return Ok([(count(usage.get("prompt_tokens"))?-cached).max(0),cached,0,count(usage.get("completion_tokens"))?]);
    }
    if usage.get("input_tokens_details").is_some_and(Value::is_object){
        let cached=count(usage.pointer("/input_tokens_details/cached_tokens"))?;
        return Ok([(count(usage.get("input_tokens"))?-cached).max(0),cached,0,count(usage.get("output_tokens"))?]);
    }
    // Anthropic's input, cache-read and cache-write counts are disjoint.
    // Nested iterations and cache TTL fields describe the same tokens.
    Ok([count(usage.get("input_tokens"))?,count(usage.get("cache_read_input_tokens"))?,count(usage.get("cache_creation_input_tokens"))?,count(usage.get("output_tokens"))?])
}
fn merge(map:&mut BTreeMap<(String,String),UsageRecord>,row:UsageRecord){
    map.entry((row.id.clone(),row.model.clone())).and_modify(|old|{
        for i in 0..4{old.usage[i]=old.usage[i].max(row.usage[i]);}
        old.timestamp=old.timestamp.into_iter().chain(row.timestamp).min();
        if row.date<old.date{old.date=row.date.clone();}
    }).or_insert(row);
}
fn read_file(path:&Path,timezone:&str)->Result<(Vec<UsageRecord>,Vec<String>),String>{
    let file=fs::File::open(path).map_err(|_|"日志无法读取")?;
    let mut rows=BTreeMap::new();let mut warnings=vec![];let mut missing=0;let mut observed_project="Unknown".to_string();
    let origin=fs::canonicalize(path).unwrap_or_else(|_|path.to_owned()).to_string_lossy().into_owned();
    for(index,line)in BufReader::new(file).split(b'\n').enumerate(){
        let line=match line{Ok(line)=>line,Err(_)=>{warnings.push("日志未完整读取，保留其他有效记录".into());break;}};
        if line.iter().all(u8::is_ascii_whitespace){continue;}
        let row:Value=match serde_json::from_slice(&line){Ok(v)=>v,Err(_)=>{warnings.push(format!("第 {} 行损坏，保留其他有效记录",index+1));continue;}};
        if let Some(project)=row["cwd"].as_str().or_else(||row["project"].as_str()){observed_project=project.to_string();}
        if row["type"]!="assistant"{continue;}
        let message=&row["message"];
        let Some(usage)=message.get("usage").filter(|v|v.is_object())else{missing+=1;continue;};
        let model=message["model"].as_str().or_else(||row["model"].as_str()).unwrap_or("unknown");
        if model.starts_with('<'){continue;}
        let counts=match counters(usage){Ok(v)=>v,Err(e)=>{warnings.push(format!("第 {} 行 {e}，未计入",index+1));continue;}};
        if counts.iter().all(|v|*v==0){continue;}
        let stamp=row["timestamp"].as_str().and_then(|s|DateTime::parse_from_rfc3339(s).ok()).map(|t|t.with_timezone(&Utc)).or_else(||row["timestamp"].as_i64().and_then(DateTime::<Utc>::from_timestamp_millis));
        let(date,timestamp)=if let Some(time)=stamp{(crate::tokenvane::date::date_key_in_timezone(time,timezone),Some(time.timestamp_millis()))}else if let Some(date)=row["date"].as_str().filter(|s|chrono::NaiveDate::parse_from_str(s,"%Y-%m-%d").is_ok()){(date.to_string(),None)}else{warnings.push(format!("第 {} 行缺少请求时间，未伪造时间",index+1));continue;};
        let id=message["id"].as_str().or_else(||row["response_id"].as_str()).or_else(||row["request_id"].as_str()).filter(|s|!s.is_empty()).map(|s|format!("response:{s}")).unwrap_or_else(||format!("log:{origin}:{index}"));
        let project=observed_project.clone();
        merge(&mut rows,UsageRecord{id,source_id:"claude-local".into(),source_label:"本机 Claude Code".into(),date,timestamp,client:"claude-code".into(),model:model.into(),project,usage:counts});
    }
    if missing>0{warnings.push(format!("{missing} 条助手记录没有 usage，无法还原其 Token"));}
    if rows.is_empty()&&!warnings.is_empty(){return Err(warnings.join("；"));}
    Ok((rows.into_values().collect(),warnings))
}

pub(crate) fn estimate_records(root:&Path,timezone:&str)->(Vec<UsageRecord>,Vec<String>,SourceInfo){
    let profiles=homes();let roots:Vec<String>=profiles.iter().map(|p|p.join("projects").to_string_lossy().into_owned()).collect();
    let path=root.join("estimate-claude-v1.json");let mut warnings=vec![];
    let mut cache:Cache=match fs::read(&path){Ok(b)=>serde_json::from_slice(&b).unwrap_or_else(|_|{warnings.push("Claude Code 统计缓存损坏，重新读取原日志".into());Cache::default()}),Err(_)=>Cache::default()};
    let mut dirty = cache.version != 1 || cache.timezone != timezone;
    if dirty {
        reindex(&mut cache.files, timezone);
        cache.timezone = timezone.into();
        cache.version = 1;
    }
    for directory in &roots {
        if !cache.homes.contains(directory) { cache.homes.push(directory.clone()); dirty = true; }
    }
    for directory in &cache.homes{if !roots.contains(directory){warnings.push(format!("{directory}：目录已不在当前配置，保留此前历史记录"));}}
    let mut scanned=BTreeSet::new();
    for folder in &roots{
        if !Path::new(folder).is_dir(){continue;}
        for entry in walkdir::WalkDir::new(folder).follow_links(false){
            let entry=match entry{Ok(e)=>e,Err(_)=>{warnings.push(format!("{folder}：部分目录无法读取"));continue;}};
            if !entry.file_type().is_file()||entry.path().extension().is_none_or(|s|s!="jsonl"){continue;}
            let key=fs::canonicalize(entry.path()).unwrap_or_else(|_|entry.path().to_owned()).to_string_lossy().into_owned();
            if !scanned.insert(key.clone()){continue;}
            let meta=match entry.metadata(){Ok(m)=>m,Err(_)=>{warnings.push(format!("{key}：无法读取文件状态，沿用此前统计"));continue;}};
            let fingerprint = fingerprint(&meta);
            if cache.files.get(&key).is_some_and(|file| file.matches(fingerprint)) { continue; }
            match read_file(entry.path(),timezone){
                Ok((records, notices)) => {
                    dirty = true;
                    let mut merged = BTreeMap::new();
                    if let Some(old) = cache.files.remove(&key) {
                        for row in old.records { merge(&mut merged, row); }
                    }
                    for row in records { merge(&mut merged, row); }
                    cache.files.insert(key, CachedFile { fingerprint, records: merged.into_values().collect(), warnings: notices });
                }
                Err(e)=>warnings.push(format!("{key}：{e}；保留此前有效统计")),
            }
        }
    }
    for home in &profiles{
        let file=home.join("stats-cache.json");let data:Value=match fs::read(&file).ok().and_then(|b|serde_json::from_slice(&b).ok()){Some(v)=>v,None=>continue,};
        let start=data["firstSessionDate"].as_str().unwrap_or_default().chars().take(10).collect::<String>();let end=data["lastComputedDate"].as_str().unwrap_or_default().chars().take(10).collect::<String>();
        if chrono::NaiveDate::parse_from_str(&start,"%Y-%m-%d").is_err()||chrono::NaiveDate::parse_from_str(&end,"%Y-%m-%d").is_err(){continue;}
        let mut file_history=vec![];
        if let Some(models)=data["modelUsage"].as_object(){for(model,usage)in models{let keys=["inputTokens","cacheReadInputTokens","cacheCreationInputTokens","outputTokens"];let values=keys.map(|key|count(usage.get(key)));if values.iter().any(Result::is_err){continue;}let values=values.map(Result::unwrap);if values.iter().any(|n|*n>0){file_history.push(serde_json::json!({"path":file,"model":model,"periodStart":start,"periodEnd":end,"usage":values}));}}}
        let key = file.to_string_lossy().into_owned();
        if !file_history.is_empty() && cache.historical.get(&key) != Some(&file_history) {
            cache.historical.insert(key, file_history);
            dirty = true;
        }
    }
    if dirty && crate::tokenvane::remote_usage::save_json(&path, &cache).is_err() {
        warnings.push("Claude Code 统计缓存保存失败".into());
    }
    let historical = cache.historical.into_values().flatten().collect();
    let mut rows = BTreeMap::new();
    for (key, file) in cache.files {
        for row in file.records { merge(&mut rows, row); }
        warnings.extend(file.warnings.iter().map(|s| format!("{key}：{s}")));
        if !scanned.contains(&key) && !Path::new(&key).exists() {
            warnings.push(format!("{key}：原日志已不可见，沿用此前统计"));
        }
    }
    if !scanned.is_empty() && rows.is_empty() {
        warnings.push("已发现 Claude Code 日志，但没有有效计量记录。失败占位消息不计为真实用量".into());
    }
    let info=SourceInfo{id:"claude-local".into(),label:"本机 Claude Code".into(),updated_at:Utc::now().to_rfc3339(),roots:cache.homes.clone(),files:scanned.len(),warnings:warnings.clone(),historical_summaries:historical};
    (rows.into_values().collect(),warnings,info)
}

#[cfg(test)]
#[test]
#[serial_test::serial]
fn isolated_claude_discovery_covers_archives_without_scanning_the_real_home() {
    let profile = tempfile::tempdir().unwrap();
    let current = profile.path().join(".claude");
    let archived = profile.path().join(".claude-archive");
    fs::create_dir_all(archived.join("projects")).unwrap();
    let _env = crate::test_support::EnvVars::new()
        .set("CC_SWITCH_TEST_HOME", profile.path())
        .set("CLAUDE_CONFIG_DIR", &current);
    let found = homes();
    assert!(found.contains(&current) && found.contains(&archived));
    assert!(found.iter().all(|p| p.starts_with(profile.path())));
}
