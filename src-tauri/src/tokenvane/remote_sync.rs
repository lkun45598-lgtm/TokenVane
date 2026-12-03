use serde::{Deserialize,Serialize};
use std::{collections::BTreeMap,fs,sync::{Arc,Mutex},time::{Duration,Instant}};
use tauri::{Emitter,Manager};

#[derive(Clone,Serialize,Deserialize)]
#[serde(rename_all="camelCase",default)]
pub struct Settings{pub enabled:bool,pub interval_minutes:u64}
impl Default for Settings{fn default()->Self{Self{enabled:false,interval_minutes:5}}}
#[derive(Clone,Default,Serialize,Deserialize)]
#[serde(rename_all="camelCase")]
pub struct Attempt{running:bool,attempted_at:String,finished_at:String,error:Option<String>}
#[derive(Default)]
pub struct State{attempts:Mutex<BTreeMap<String,Attempt>>}

fn settings()->Result<Settings,String>{
    match fs::read(crate::tokenvane::workspace_sources::data_root().join("remote-auto-sync-v1.json")){
        Ok(bytes)=>serde_json::from_slice(&bytes).map_err(|_|"服务器自动同步设置损坏，请重新保存".into()),
        Err(e) if e.kind()==std::io::ErrorKind::NotFound=>Ok(Settings::default()),
        Err(_)=>Err("无法读取服务器自动同步设置".into()),
    }
}
#[tauri::command]
pub fn get_remote_auto_sync(app:tauri::AppHandle)->Result<serde_json::Value,String>{
    let config=settings()?;
    let state=app.state::<Arc<State>>();let attempts=state.attempts.lock().map_err(|_|"同步状态繁忙")?.clone();
    Ok(serde_json::json!({"enabled":config.enabled,"intervalMinutes":config.interval_minutes,"attempts":attempts}))
}
#[tauri::command]
pub fn set_remote_auto_sync(enabled:bool,interval_minutes:Option<u64>)->Result<(),String>{
    let config=Settings{enabled,interval_minutes:interval_minutes.unwrap_or(5)};
    if !(1..=1440).contains(&config.interval_minutes){return Err("自动同步间隔需为 1 至 1440 分钟".into());}
    let root=crate::tokenvane::workspace_sources::data_root();fs::create_dir_all(&root).map_err(|_|"无法创建同步设置目录")?;
    crate::tokenvane::remote_usage::save_json(&root.join("remote-auto-sync-v1.json"),&config)
}

pub fn record(app:&tauri::AppHandle,id:&str,running:bool,error:Option<String>){
    let state=app.state::<Arc<State>>();
    if let Ok(mut attempts)=state.attempts.lock(){
        let item=attempts.entry(id.into()).or_default();item.running=running;item.error=error;
        if running{item.attempted_at=chrono::Utc::now().to_rfc3339();}else{item.finished_at=chrono::Utc::now().to_rfc3339();}
        let _=crate::tokenvane::remote_usage::save_json(&crate::tokenvane::workspace_sources::data_root().join("remote-auto-sync-state-v1.json"),&*attempts);
    }
    let _=app.emit("remote-usage-sync-updated",serde_json::json!({"sourceId":id,"running":running}));
}

pub fn start(app:tauri::AppHandle){
    let state=Arc::new(State::default());
    if let Ok(bytes)=fs::read(crate::tokenvane::workspace_sources::data_root().join("remote-auto-sync-state-v1.json")){
        if let Ok(mut attempts)=serde_json::from_slice::<BTreeMap<String,Attempt>>(&bytes){
            for item in attempts.values_mut(){item.running=false;}
            if let Ok(mut target)=state.attempts.lock(){*target=attempts;}
        }
    }
    app.manage(state);
    std::thread::spawn(move||{
        let mut next=BTreeMap::<String,Instant>::new();let mut was_enabled=false;
        loop{
            let config=settings().unwrap_or_default();
            if !config.enabled{was_enabled=false;next.clear();std::thread::sleep(Duration::from_secs(2));continue;}
            if !was_enabled{next.clear();was_enabled=true;}
            let ids=crate::tokenvane::remote_usage::source_ids(&app).unwrap_or_default();next.retain(|key,_|ids.contains(key));
            for id in ids{
                if !settings().is_ok_and(|s|s.enabled){break;}
                if next.get(&id).is_some_and(|time|*time>Instant::now())||crate::tokenvane::remote_usage::is_syncing(&id){continue;}
                let result=tauri::async_runtime::block_on(crate::tokenvane::remote_usage::sync_remote_usage(app.clone(),id.clone()));
                if result.is_err(){log::warn!("Automatic server usage sync failed for {id}; previous snapshot retained");}
                let mut delay=Duration::from_secs(config.interval_minutes*60);
                #[cfg(feature="e2e")]
                if let Ok(seconds)=std::env::var("CODEX_USAGE_AUTO_SYNC_TEST_SECONDS"){if let Ok(seconds)=seconds.parse::<u64>(){delay=Duration::from_secs(seconds.max(1));}}
                next.insert(id,Instant::now()+delay);
            }
            std::thread::sleep(Duration::from_secs(2));
        }
    });
}

#[tauri::command]
pub async fn get_ssh_agent_status()->Result<serde_json::Value,String>{
    tauri::async_runtime::spawn_blocking(crate::tokenvane::ssh_auth::status).await.map_err(|_|"SSH 代理检查未完成".to_string())?
}

#[tauri::command]
pub fn open_ssh_agent_setup(app:tauri::AppHandle)->Result<(),String>{crate::tokenvane::ssh_auth::open_setup(&app)}
