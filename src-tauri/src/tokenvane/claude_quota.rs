use chrono::{DateTime,Utc};
use serde::{Deserialize,Serialize};
use serde_json::{json,Value};
use sha2::{Digest,Sha256};
use std::{fs,io::Read,path::PathBuf,sync::Mutex,time::Duration};

static QUERY:Mutex<()>=Mutex::new(());

fn profiles()->Vec<(String,PathBuf)>{
    crate::tokenvane::claude_usage::active_homes().into_iter().map(|path|{
        let id=format!("{:x}",Sha256::digest(path.to_string_lossy().as_bytes()));(id,path)
    }).collect()
}
fn home(id:&str)->Result<PathBuf,String>{profiles().into_iter().find(|(key,_)|key==id).map(|(_,p)|p).ok_or_else(||"Claude 配置目录已变化，请重新检测登录".into())}

#[cfg(any(test,target_os="macos"))]
fn keychain_service(path:&std::path::Path,default_home:&std::path::Path,explicit:bool)->String{
    // Claude Code 2.1.142: config-dir scoped entries use the first 8 SHA256 hex digits.
    if path==default_home&&!explicit{return "Claude Code-credentials".into();}
    format!("Claude Code-credentials-{}",&format!("{:x}",Sha256::digest(path.to_string_lossy().as_bytes()))[..8])
}

#[cfg(target_os="macos")]
fn profile_keychain_service(path:&std::path::Path)->String{
    let default=dirs::home_dir().unwrap_or_default().join(".claude");
    let explicit=std::env::var_os("CLAUDE_CONFIG_DIR").is_some_and(|configured|PathBuf::from(configured)==path);
    keychain_service(path,&default,explicit)
}

#[cfg(target_os="macos")]
fn keychain_user()->String{
    let user=std::env::var("USER").ok().filter(|s|!s.is_empty()).or_else(||{
        crate::tokenvane::background_process::command("/usr/bin/id").arg("-un").output().ok().filter(|o|o.status.success()).map(|o|String::from_utf8_lossy(&o.stdout).trim().to_owned())
    }).unwrap_or_default();
    if !user.is_empty()&&user.bytes().all(|b|b.is_ascii_alphanumeric()||b"._-".contains(&b)){user}else{"claude-code-user".into()}
}

fn read_credentials(path:&std::path::Path)->Result<Value,String>{
    #[cfg(target_os="macos")]
    match crate::tokenvane::macos_keychain::read(&profile_keychain_service(path),&keychain_user()){
        Ok(Some(bytes))=>{
            if bytes.len()>1024*1024{return Err("Claude 登录数据过大，无法读取".into());}
            return serde_json::from_slice(&bytes).map_err(|_|"Claude 钥匙串登录数据无效，请在 Claude Code 重新登录".into());
        },
        Err(error) if !path.join(".credentials.json").is_file()=>return Err(error),
        _=>{}, // Claude Code itself uses this profile's file when Keychain is unavailable.
    }
    let bytes=fs::read(path.join(".credentials.json")).map_err(|_|"未找到 Claude 订阅登录。请先在 Claude Code 中运行 claude auth login，再重新查询；日志统计仍可使用")?;
    if bytes.len()>1024*1024{return Err("Claude 登录文件过大，无法读取".into());}
    serde_json::from_slice(&bytes).map_err(|_|"Claude 登录文件损坏，请在 Claude Code 重新登录".into())
}

#[cfg(test)]
mod platform_tests{
    use super::*;
    use std::path::Path;
    #[test]
    fn macos_keychain_names_match_claude_config_directory_scoping(){
        let default=Path::new("/Users/alice/.claude");
        assert_eq!(keychain_service(default,default,false),"Claude Code-credentials");
        assert_eq!(keychain_service(Path::new("/Users/alice/.claude-work"),default,true),"Claude Code-credentials-be865d75");
        assert_ne!(keychain_service(default,default,true),"Claude Code-credentials");
        assert_ne!(keychain_service(Path::new("/Users/alice/.claude-work"),default,true),keychain_service(Path::new("/Users/alice/.claude-personal"),default,true));
    }
    #[cfg(target_os="macos")]
    #[test]
    fn macos_claude_keychain_credentials_are_read_without_writing_a_file(){
        let path=std::env::temp_dir().join(format!("tokenvane-claude-keychain-{}",uuid::Uuid::new_v4()));
        let service=profile_keychain_service(&path);let account=keychain_user();
        struct Cleanup(String,String);
        impl Drop for Cleanup{fn drop(&mut self){let _=crate::tokenvane::macos_keychain::delete(&self.0,&self.1);}}
        let _cleanup=Cleanup(service.clone(),account.clone());
        crate::tokenvane::macos_keychain::save(&service,&account,br#"{"claudeAiOauth":{"accessToken":"synthetic-oauth-token"}}"#).unwrap();
        assert!(credentials_detected(&path));
        assert_eq!(read_credentials(&path).unwrap()["claudeAiOauth"]["accessToken"],"synthetic-oauth-token");
        assert!(!path.join(".credentials.json").exists());
        assert!(read_credentials(&path.with_extension("another-profile")).is_err());
    }
}

fn credentials_detected(path:&std::path::Path)->bool{
    if path.join(".credentials.json").is_file(){return true;}
    #[cfg(target_os="macos")]
    {return crate::tokenvane::macos_keychain::exists(&profile_keychain_service(path),&keychain_user()).unwrap_or(false);}
    #[cfg(not(target_os="macos"))]
    false
}

#[tauri::command]
pub async fn get_claude_profiles()->Result<Value,String>{
    tauri::async_runtime::spawn_blocking(||{
        json!(profiles().into_iter().enumerate().map(|(index,(id,path))|json!({"id":id,"path":path,"credentialFileFound":credentials_detected(&path)||index==0&&std::env::var("CLAUDE_CODE_OAUTH_TOKEN").is_ok_and(|s|!s.is_empty())})).collect::<Vec<_>>())
    }).await.map_err(|_|"Claude 登录检测未完成".into())
}

fn auth(id:&str)->Result<(String,String,String),String>{
    let path=home(id)?;
    let first=profiles().first().is_some_and(|(key,_)|key==id);
    let env=first.then(||std::env::var("CLAUDE_CODE_OAUTH_TOKEN").ok()).flatten().filter(|s|!s.trim().is_empty());
    let(token,plan)=if let Some(token)=env{(token,String::new())}else{
        let value=read_credentials(&path)?;
        let oauth=&value["claudeAiOauth"];
        if oauth["expiresAt"].as_i64().is_some_and(|expires|expires<=Utc::now().timestamp_millis()){return Err("Claude 登录凭据已过期，请在 Claude Code 重新登录后重试；本软件不会修改登录凭据".into());}
        let token=oauth["accessToken"].as_str().filter(|s|!s.is_empty()).ok_or("此目录没有 Claude 订阅 OAuth 登录。API Key、第三方模型和云平台认证不能代替 Claude 订阅额度")?.to_string();
        let plan=oauth["subscriptionType"].as_str().filter(|s|s.len()<80).unwrap_or_default().to_string();
        (token,plan)
    };
    if token.contains(['\r','\n'])||token.len()>16384{return Err("Claude 登录凭据格式无效，请重新登录".into());}
    let account=format!("{:x}",Sha256::digest(format!("{id}\n{token}").as_bytes()));
    Ok((token,account,plan))
}

#[derive(Serialize,Deserialize)]
struct Stored{account:String,snapshot:Value,next_attempt_ms:i64}
fn cache_path(id:&str)->PathBuf{crate::tokenvane::workspace_sources::data_root().join("claude-quota-v1").join(format!("{id}.json"))}
fn read_cache(id:&str)->Option<Stored>{fs::read(cache_path(id)).ok().and_then(|b|serde_json::from_slice(&b).ok())}
fn save_cache(id:&str,cache:&Stored)->Result<(),String>{
    let path=cache_path(id);if let Some(parent)=path.parent(){fs::create_dir_all(parent).map_err(|_|"无法保存 Claude 额度缓存")?;}
    crate::tokenvane::remote_usage::save_json(&path,cache)
}

#[tauri::command]
pub async fn get_cached_claude_quota(profile_id:String)->Result<Option<Value>,String>{
    tauri::async_runtime::spawn_blocking(move||{
        let(_,account,_)=auth(&profile_id).ok()?;
        read_cache(&profile_id).filter(|cache|cache.account==account&&!cache.snapshot.is_null()).map(|cache|cache.snapshot)
    }).await.map_err(|_|"Claude 额度缓存读取未完成".into())
}

fn parse_quota(value:&Value,id:&str,plan:&str)->Result<Value,String>{
    let mut windows=vec![];
    for(key,label)in[("five_hour","5 小时额度"),("seven_day","每周总额度"),("seven_day_sonnet","Sonnet 每周额度"),("seven_day_opus","Opus 每周额度"),("seven_day_oauth_apps","OAuth 应用每周额度"),("seven_day_cowork","Cowork 每周额度")]{
        let Some(item)=value.get(key).filter(|v|v.is_object())else{continue;};
        let used=match item.get("utilization"){None|Some(Value::Null)=>None,Some(v)=>Some(v.as_f64().filter(|n|n.is_finite()&&(0.0..=100.0).contains(n)).ok_or("Claude 额度百分比无效，未按零处理")?)};
        let reset=match item.get("resets_at"){None|Some(Value::Null)=>None,Some(v)=>Some(v.as_str().filter(|s|DateTime::parse_from_rfc3339(s).is_ok()).ok_or("Claude 额度重置时间无效")?)};
        windows.push(json!({"key":key,"label":label,"usedPercent":used,"remainingPercent":used.map(|n|100.0-n),"resetsAt":reset}));
    }
    if windows.is_empty(){return Err("服务未返回可识别的 Claude 订阅额度；没有把缺失数据当作零或无限额度".into());}
    Ok(json!({"profileId":id,"checkedAt":Utc::now().to_rfc3339(),"plan":plan,"windows":windows}))
}

#[tauri::command]
pub async fn fetch_claude_quota(profile_id:String,force:Option<bool>)->Result<Value,String>{
    tauri::async_runtime::spawn_blocking(move||{
        let _lock=QUERY.lock().map_err(|_|"Claude 额度查询忙，请稍后重试")?;
        let(token,account,plan)=auth(&profile_id)?;
        let mut previous=read_cache(&profile_id).filter(|v|v.account==account);
        let now=Utc::now().timestamp_millis();
        if let Some(cache)=&previous{
            if cache.next_attempt_ms>now{return Err(format!("Claude 额度服务限流，请在 {} 秒后重试；上次成功结果仍保留",(cache.next_attempt_ms-now+999)/1000));}
            if !force.unwrap_or(false)&&cache.snapshot["checkedAt"].as_str().and_then(|s|DateTime::parse_from_rfc3339(s).ok()).is_some_and(|t|now-t.timestamp_millis()<60_000){return Ok(cache.snapshot.clone());}
        }
        // Compatibility endpoint used by Claude Code. Fixed origin, read-only,
        // redirects disabled; no model request or token refresh is performed.
        let(status,retry_after,value)={
            #[cfg(feature="e2e")]
            if let Some(path)=std::env::var_os("CODEX_USAGE_CLAUDE_QUOTA_FIXTURE"){
                let fixture:Value=serde_json::from_slice(&fs::read(path).map_err(|_|"额度测试夹具无法读取")?).map_err(|_|"额度测试夹具无效")?;
                (fixture["status"].as_u64().unwrap_or(200) as u16,fixture["retryAfter"].as_i64().unwrap_or(300),fixture["body"].clone())
            }else{request(&token)?}
            #[cfg(not(feature="e2e"))]
            {request(&token)?}
        };
        if auth(&profile_id).ok().map(|(_,current,_)|current).as_deref()!=Some(account.as_str()){return Err("Claude 登录在查询期间发生变化，未采用旧账号结果；请重新查询".into());}
        if status==429{
            let mut cache=previous.take().unwrap_or(Stored{account,snapshot:Value::Null,next_attempt_ms:0});
            cache.next_attempt_ms=now+retry_after.clamp(1,86400)*1000;save_cache(&profile_id,&cache)?;
            return Err(format!("Claude 额度服务限流，请在 {} 秒后重试；上次成功结果仍保留",retry_after.clamp(1,86400)));
        }
        if status==401||status==403{return Err("Claude 登录已失效或没有额度查询权限，请在 Claude Code 重新登录；API Key 不提供订阅额度".into());}
        if !(200..300).contains(&status){return Err(format!("Claude 额度服务返回 HTTP {status}，请稍后重试"));}
        let snapshot=parse_quota(&value,&profile_id,&plan)?;
        save_cache(&profile_id,&Stored{account,snapshot:snapshot.clone(),next_attempt_ms:0})?;
        Ok(snapshot)
    }).await.map_err(|_|"Claude 额度查询任务未完成".to_string())?
}

fn request(token:&str)->Result<(u16,i64,Value),String>{
    let client=reqwest::blocking::Client::builder().redirect(reqwest::redirect::Policy::none()).connect_timeout(Duration::from_secs(10)).timeout(Duration::from_secs(25)).build().map_err(|_|"无法创建 Claude 额度连接")?;
    let response=client.get("https://api.anthropic.com/api/oauth/usage").bearer_auth(token).header("anthropic-beta","oauth-2025-04-20").header("User-Agent","Codex-Usage-Desktop/7.3.0").send().map_err(|_|"无法连接 Claude 额度服务，请检查网络；本地用量仍可查看")?;
    let status=response.status().as_u16();let retry=response.headers().get("retry-after").and_then(|v|v.to_str().ok()).and_then(|s|s.parse::<i64>().ok()).unwrap_or(300);
    if !(200..300).contains(&status){return Ok((status,retry,Value::Null));}
    let mut bytes=vec![];response.take(1024*1024+1).read_to_end(&mut bytes).map_err(|_|"Claude 额度响应读取失败")?;
    if bytes.len()>1024*1024{return Err("Claude 额度响应超过大小限制".into());}
    let value=serde_json::from_slice(&bytes).map_err(|_|"Claude 额度服务没有返回有效数据")?;
    Ok((status,retry,value))
}
