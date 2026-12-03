#[cfg(windows)]
use std::{fs,path::PathBuf};
#[cfg(windows)]
use base64::{Engine,engine::general_purpose::STANDARD};

#[cfg(windows)]
fn key_path()->PathBuf{crate::tokenvane::workspace_sources::data_root().join("deepseek-api-key.dpapi.json")}

#[cfg(windows)]
fn crypt(bytes:&[u8],protect:bool)->Result<Vec<u8>,String>{
    use windows_sys::Win32::{Security::Cryptography::{CryptProtectData,CryptUnprotectData,CRYPT_INTEGER_BLOB,CRYPTPROTECT_UI_FORBIDDEN},Foundation::LocalFree};
    let input=CRYPT_INTEGER_BLOB{cbData:bytes.len() as u32,pbData:bytes.as_ptr() as *mut u8};
    let mut output=CRYPT_INTEGER_BLOB{cbData:0,pbData:std::ptr::null_mut()};
    let ok=unsafe{if protect{CryptProtectData(&input,std::ptr::null(),std::ptr::null(),std::ptr::null(),std::ptr::null(),CRYPTPROTECT_UI_FORBIDDEN,&mut output)}else{CryptUnprotectData(&input,std::ptr::null_mut(),std::ptr::null(),std::ptr::null(),std::ptr::null(),CRYPTPROTECT_UI_FORBIDDEN,&mut output)}};
    if ok==0{return Err("Windows 无法加密或解锁 API Key，请重新输入".into());}
    let result=unsafe{std::slice::from_raw_parts(output.pbData,output.cbData as usize).to_vec()};
    unsafe{LocalFree(output.pbData as *mut _);}Ok(result)
}

#[cfg(target_os="macos")]
const SERVICE:&str="com.ccusage.codex.desktop";
#[cfg(target_os="macos")]
fn keychain_account()->String{
    // An isolated e2e account must never overwrite this user's real API key.
    #[cfg(feature="e2e")]
    if let Some(root)=std::env::var_os("CODEX_USAGE_TEST_DATA_DIR"){
        use sha2::{Digest,Sha256};
        return format!("deepseek-api-key-e2e-{:x}",Sha256::digest(root.to_string_lossy().as_bytes()));
    }
    "deepseek-api-key".into()
}

pub(crate) fn configured()->Result<bool,String>{
    #[cfg(windows)]{return Ok(key_path().is_file());}
    #[cfg(target_os="macos")]{return crate::tokenvane::macos_keychain::exists(SERVICE,&keychain_account());}
    #[cfg(not(any(windows,target_os="macos")))]{Ok(false)}
}

pub(crate) fn load()->Result<String,String>{
    #[cfg(windows)]{
        let value:serde_json::Value=serde_json::from_slice(&fs::read(key_path()).map_err(|_|"请填写 DeepSeek API Key，或设置 DEEPSEEK_API_KEY 环境变量")?).map_err(|_|"API Key 配置损坏，请重新输入")?;
        let bytes=STANDARD.decode(value["encrypted"].as_str().ok_or("API Key 配置损坏")?).map_err(|_|"API Key 配置损坏")?;
        return String::from_utf8(crypt(&bytes,false)?).map_err(|_|"无法解锁 API Key".into());
    }
    #[cfg(target_os="macos")]{
        let bytes=crate::tokenvane::macos_keychain::read(SERVICE,&keychain_account())?.ok_or("请填写 DeepSeek API Key，或设置 DEEPSEEK_API_KEY 环境变量")?;
        return String::from_utf8(bytes).map_err(|_|"钥匙串中的 API Key 无效，请重新配置".into());
    }
    #[cfg(not(any(windows,target_os="macos")))]{Err("当前平台请使用 DEEPSEEK_API_KEY 环境变量或仅本次查询".into())}
}

pub(crate) fn save(key:&str)->Result<(),String>{
    #[cfg(windows)]{
        let encrypted=STANDARD.encode(crypt(key.as_bytes(),true)?);
        let path=key_path();if let Some(parent)=path.parent(){fs::create_dir_all(parent).map_err(|_|"无法创建账号配置目录")?;}
        return crate::tokenvane::remote_usage::save_json(&path,&serde_json::json!({"version":1,"encrypted":encrypted}));
    }
    #[cfg(target_os="macos")]{return crate::tokenvane::macos_keychain::save(SERVICE,&keychain_account(),key.as_bytes());}
    #[cfg(not(any(windows,target_os="macos")))]{let _=key;Err("当前平台请使用 DEEPSEEK_API_KEY 环境变量或仅本次查询".into())}
}

pub(crate) fn forget()->Result<(),String>{
    #[cfg(windows)]{return match fs::remove_file(key_path()){Ok(())=>Ok(()),Err(e) if e.kind()==std::io::ErrorKind::NotFound=>Ok(()),Err(_)=>Err("无法移除保存的 API Key".into())};}
    #[cfg(target_os="macos")]{return crate::tokenvane::macos_keychain::delete(SERVICE,&keychain_account());}
    #[cfg(not(any(windows,target_os="macos")))]{Ok(())}
}

#[cfg(all(test,windows))]
mod tests{
    use super::*;
    #[test]
    fn windows_dpapi_roundtrip(){
        let encrypted=crypt(b"synthetic-token",true).unwrap();
        assert_ne!(encrypted,b"synthetic-token");
        assert_eq!(crypt(&encrypted,false).unwrap(),b"synthetic-token");
    }
}
