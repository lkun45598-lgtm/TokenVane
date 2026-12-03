//! Private, durable replacement for account stores; never unlink the old store first.
use std::{fs, io::Write, path::Path};

pub(crate) fn write(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let parent = path.parent().ok_or("账号存储路径无效")?;
    fs::create_dir_all(parent).map_err(|_| "无法创建账号存储目录")?;
    let temporary = parent.join(format!(".account-{}.tmp", uuid::Uuid::new_v4()));
    let result = (|| {
        let mut options = fs::OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(unix)] {
            use std::os::unix::fs::OpenOptionsExt;
            options.mode(0o600);
        }
        let mut file = options.open(&temporary).map_err(|_| "无法准备账号存储")?;
        #[cfg(windows)] super::native_windows::restrict_permissions(&temporary, false)?;
        file.write_all(bytes).and_then(|_| file.sync_all()).map_err(|_| "无法保存账号存储")?;
        drop(file);
        #[cfg(windows)] {
            use std::os::windows::ffi::OsStrExt;
            use windows_sys::Win32::Storage::FileSystem::{MoveFileExW, MOVEFILE_REPLACE_EXISTING, MOVEFILE_WRITE_THROUGH};
            let from: Vec<u16> = temporary.as_os_str().encode_wide().chain(Some(0)).collect();
            let to: Vec<u16> = path.as_os_str().encode_wide().chain(Some(0)).collect();
            if unsafe { MoveFileExW(from.as_ptr(), to.as_ptr(), MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH) } == 0 {
                return Err("无法替换账号存储".to_string());
            }
        }
        #[cfg(not(windows))] fs::rename(&temporary, path).map_err(|_| "无法替换账号存储")?;
        Ok(())
    })();
    let _ = fs::remove_file(&temporary);
    result
}
