use serde_json::{json,Value};
use std::{fs,io::Read,path::PathBuf,time::Duration};
#[tauri::command]
pub fn deepseek_api_configured()->Result<bool,String>{
    if std::env::var("DEEPSEEK_API_KEY").is_ok_and(|s|!s.trim().is_empty()){return Ok(true);}
    crate::tokenvane::secure_store::configured()
}

#[tauri::command]
pub fn forget_deepseek_api_key()->Result<(),String>{crate::tokenvane::secure_store::forget()}

fn harness_grant()->Result<String,String>{
    let home=crate::tokenvane::workspace_sources::path("deepseek",std::env::var_os("DSH_HOME").map(PathBuf::from).unwrap_or_else(||dirs::home_dir().unwrap_or_default().join(".dsh")));
    let raw=fs::read(home.join(".credentials.yaml")).map_err(|_|"请先在 DeepSeek Harness 登录账号，再刷新额度")?;
    if raw.len()>2*1024*1024{return Err("Harness 凭据文件过大，无法读取".into());}
    let value:Value=serde_yaml::from_slice(&raw).map_err(|_|"Harness 凭据格式不受支持，请在客户端重新登录")?;
    let record=&value["records"]["deepseek-account-platform/default"];
    let grant=&record["payload"];
    if record["kind"]!="grant"||grant["version"]!=1||grant["issuer"].as_str().is_none_or(|v|v.trim_end_matches('/')!="https://platform.deepseek.com") {return Err("未找到官方 DeepSeek Harness 登录状态，请在客户端登录；自定义部署暂不查询".into());}
    grant["token"].as_str().filter(|s|!s.is_empty()&&s.len()<16384).map(str::to_owned).ok_or_else(||"Harness 登录状态无效，请重新登录".into())
}

fn read_response(response:reqwest::blocking::Response)->Result<Value,String>{
    if response.status()==401||response.status()==403{return Err("账号凭据无效或无权查询，请重新登录或检查 API Key".into());}
    if !response.status().is_success(){return Err(format!("额度服务返回 HTTP {}，请稍后重试",response.status().as_u16()));}
    let mut bytes=vec![];response.take(1024*1024+1).read_to_end(&mut bytes).map_err(|_|"额度响应读取失败")?;
    if bytes.len()>1024*1024{return Err("额度响应超过大小限制".into());}
    serde_json::from_slice(&bytes).map_err(|_|"额度服务没有返回有效数据".into())
}

fn amount(value:&Value)->Result<String,String>{
    value.as_str().filter(|s|s.len()<80&&s.parse::<f64>().is_ok_and(|n|n.is_finite())).map(str::to_owned).ok_or_else(||"额度服务返回了无效金额".into())
}

fn project_balance(kind:&str,value:&Value)->Result<Value,String>{
    let mut items=vec![];
    if kind=="api"{
        for wallet in value["balance_infos"].as_array().ok_or("未返回 API 余额")?{
            let currency=wallet["currency"].as_str().filter(|s|matches!(*s,"CNY"|"USD")).ok_or("无法识别余额币种")?;
            for(key,label)in[("total_balance","可用余额"),("topped_up_balance","充值余额"),("granted_balance","赠金余额")]{items.push(json!({"currency":currency,"label":label,"amount":amount(&wallet[key])?}));}
        }
    }else{
        if value["code"]!=0||value["data"]["biz_code"]!=0{return Err("Harness 账号余额查询失败，请在客户端检查登录状态".into());}
        let data=&value["data"]["biz_data"];
        for(key,label)in[("normal_wallets","充值余额"),("bonus_wallets","赠金余额")]{
            for wallet in data[key].as_array().ok_or("Harness 未返回有效钱包信息")?{
                let currency=wallet["currency"].as_str().filter(|s|matches!(*s,"CNY"|"USD")).ok_or("无法识别余额币种")?;
                items.push(json!({"currency":currency,"label":label,"amount":amount(&wallet["balance"])?}));
            }
        }
    }
    Ok(json!({"kind":kind,"checkedAt":chrono::Utc::now().to_rfc3339(),"items":items}))
}

#[tauri::command]
pub async fn fetch_deepseek_balance(kind:String,api_key:Option<String>,remember:Option<bool>)->Result<Value,String>{
    if !matches!(kind.as_str(),"api"|"harness"){return Err("不支持的 DeepSeek 账号类型".into());}
    tauri::async_runtime::spawn_blocking(move||{
        #[cfg(feature="e2e")]
        if let Some(path)=std::env::var_os("CODEX_USAGE_DEEPSEEK_QUOTA_FIXTURE"){
            let value:Value=serde_json::from_slice(&fs::read(path).map_err(|_|"额度测试夹具无法读取")?).map_err(|_|"额度测试夹具无效")?;
            let snapshot=project_balance(&kind,&value[&kind])?;
            if kind=="api"&&remember==Some(true){
                let token=api_key.unwrap_or_default();
                crate::tokenvane::secure_store::save(&token)?;
            }
            return Ok(snapshot);
        }
        let token=if kind=="harness"{harness_grant()?}else{api_key.filter(|s|!s.trim().is_empty()).or_else(||std::env::var("DEEPSEEK_API_KEY").ok().filter(|s|!s.trim().is_empty())).map(Ok).unwrap_or_else(crate::tokenvane::secure_store::load)?};
        if token.contains(['\r','\n'])||token.len()>16384{return Err("API Key 格式无效".into());}
        let client=reqwest::blocking::Client::builder().redirect(reqwest::redirect::Policy::none()).connect_timeout(Duration::from_secs(10)).timeout(Duration::from_secs(30)).build().map_err(|_|"无法创建额度连接")?;
        // Fixed origins prevent a configured base URL from redirecting credentials.
        let request=if kind=="harness"{client.get("https://platform.deepseek.com/api/v0/users/get_user_summary").header("x-dsh-auth-token",&token)}else{client.get("https://api.deepseek.com/user/balance").bearer_auth(&token)};
        let value=read_response(request.send().map_err(|_|"无法连接 DeepSeek 额度服务，请检查网络后重试")?)?;
        let snapshot=project_balance(&kind,&value)?;
        if kind=="api"&&remember==Some(true){
            crate::tokenvane::secure_store::save(&token)?;
        }
        Ok(snapshot)
    }).await.map_err(|_|"额度查询任务未完成".to_string())?
}
