use std::{fs,path::PathBuf,process::Command};

#[cfg(target_os="macos")]
pub(crate) fn apply_agent_environment(command:&mut Command){
    use std::os::unix::fs::FileTypeExt;
    let valid=|path:&std::ffi::OsStr|fs::metadata(path).is_ok_and(|m|m.file_type().is_socket());
    let explicit=command.get_envs().find(|(key,_)|*key=="SSH_AUTH_SOCK").and_then(|(_,value)|value).filter(|s|valid(s));
    if explicit.is_some(){return;}
    if let Some(socket)=std::env::var_os("SSH_AUTH_SOCK").filter(|s|valid(s)){command.env("SSH_AUTH_SOCK",socket);return;}
    // Finder-launched applications may lack the shell's SSH_AUTH_SOCK.
    if let Ok(output)=crate::tokenvane::background_process::command("/bin/launchctl").args(["getenv","SSH_AUTH_SOCK"]).output(){
        let socket=String::from_utf8_lossy(&output.stdout).trim().to_owned();
        if output.status.success()&&!socket.is_empty()&&valid(std::ffi::OsStr::new(&socket)){command.env("SSH_AUTH_SOCK",socket);}
    }
}

#[cfg(not(target_os="macos"))]
pub(crate) fn apply_agent_environment(_command:&mut Command){}

pub(crate) fn status()->Result<serde_json::Value,String>{
    #[cfg(windows)]
    let add=std::env::var_os("WINDIR").map(PathBuf::from).unwrap_or_else(||"C:\\Windows".into()).join("System32/OpenSSH/ssh-add.exe");
    #[cfg(not(windows))]
    let add=PathBuf::from("/usr/bin/ssh-add");
    if !add.is_file(){return Ok(serde_json::json!({"platform":std::env::consts::OS,"available":false,"ready":false,"keys":0}));}
    let mut command=crate::tokenvane::background_process::command(add);command.arg("-l");
    #[cfg(windows)]command.env_remove("SSH_AUTH_SOCK");
    apply_agent_environment(&mut command);
    let output=command.output().map_err(|_|"无法检查本机 SSH 密钥代理")?;
    let ready=output.status.success();
    let keys=if ready{String::from_utf8_lossy(&output.stdout).lines().filter(|s|!s.trim().is_empty()).count()}else{0};
    Ok(serde_json::json!({"platform":std::env::consts::OS,"available":true,"ready":ready,"keys":keys}))
}

pub(crate) fn open_setup(app:&tauri::AppHandle)->Result<(),String>{
    #[cfg(windows)]{
        let _=app;
        let root=crate::tokenvane::workspace_sources::data_root().join("tools");fs::create_dir_all(&root).map_err(|_|"无法写入 SSH 配置工具")?;
        let script=root.join("Configure-SshAgent.ps1");fs::write(&script,include_bytes!("../../../scripts/Configure-SshAgent.ps1")).map_err(|_|"无法写入 SSH 配置工具")?;
        use std::os::windows::process::CommandExt;
        // Interactive system console; passphrases never enter Tauri or a log.
        Command::new("powershell.exe").args(["-NoProfile","-ExecutionPolicy","Bypass","-File"]).arg(script).creation_flags(0x00000010).spawn().map_err(|_|"无法打开 SSH 首次配置窗口")?;
        return Ok(());
    }
    #[cfg(target_os="macos")]{
        use std::os::unix::fs::PermissionsExt;
        let root=crate::tokenvane::workspace_sources::data_root().join("tools");fs::create_dir_all(&root).map_err(|_|"无法写入 SSH 配置工具")?;
        fs::set_permissions(&root,fs::Permissions::from_mode(0o700)).map_err(|_|"无法保护 SSH 配置工具目录")?;
        let script=root.join("Configure-SshAgent.command");
        fs::write(&script,include_bytes!("../../../scripts/Configure-SshAgent.command")).map_err(|_|"无法写入 SSH 配置工具")?;
        fs::set_permissions(&script,fs::Permissions::from_mode(0o700)).map_err(|_|"无法设置 SSH 配置工具权限")?;
        let mut keys=crate::tokenvane::remote_usage::identity_files(app)?;
        if keys.is_empty(){
            if let Some(home)=dirs::home_dir(){for name in ["id_ed25519","id_rsa","id_ecdsa"]{let path=home.join(".ssh").join(name);if path.is_file(){keys.push(path);}}}
        }
        let paths=keys.into_iter().filter(|p|p.is_file()).map(|p|p.to_string_lossy().into_owned()).collect::<Vec<_>>().join("\n");
        let list=root.join("ssh-key-paths.txt");fs::write(&list,format!("{paths}\n")).map_err(|_|"无法写入 SSH 密钥路径")?;
        fs::set_permissions(&list,fs::Permissions::from_mode(0o600)).map_err(|_|"无法保护 SSH 密钥路径")?;
        crate::tokenvane::background_process::command("/usr/bin/open").args(["-a","Terminal"]).arg(script).spawn().map_err(|_|"无法打开 macOS 终端配置窗口")?;
        return Ok(());
    }
    #[cfg(not(any(windows,target_os="macos")))]{let _=app;Err("请在本机终端使用 ssh-add 加载 SSH 密钥".into())}
}
