use std::{fs, path::PathBuf};

pub fn get_home_dir() -> PathBuf {
    #[cfg(any(test, feature = "e2e"))]
    return std::env::var_os("CC_SWITCH_TEST_HOME")
        .map(PathBuf::from)
        .expect("Tests require an isolated CC_SWITCH_TEST_HOME");
    #[cfg(not(any(test, feature = "e2e")))]
    dirs::home_dir().expect("无法确定用户主目录")
}

pub fn get_app_config_dir() -> PathBuf {
    get_home_dir().join(".tokenvane-studio")
}

pub fn prepare() -> std::io::Result<()> {
    let root = get_app_config_dir();
    fs::create_dir_all(&root)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&root, fs::Permissions::from_mode(0o700))?;
    }
    Ok(())
}
