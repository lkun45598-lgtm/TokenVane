//! Install into a writable application directory only. Leave user data and
//! unrelated files alone, and retain the old release for manual recovery.
use super::ReadyUpdate;
use anyhow::{anyhow, ensure, Context, Result};
use std::{
    fs,
    io::{self, Cursor, Read},
    path::{Path, PathBuf},
};
use zip::ZipArchive;

const MAX_UNPACKED: u64 = 512 * 1024 * 1024;

pub(super) fn replace(info: &ReadyUpdate, bytes: &[u8]) -> Result<()> {
    let exe = std::env::current_exe()?;
    #[cfg(target_os = "windows")]
    {
        ensure!(
            exe.file_name() == Some("TokenVane.exe".as_ref()),
            "请在完整的 TokenVane 便携版中安装。"
        );
        let root = exe.parent().context("缺少程序目录")?;
        windows(root, info, bytes)
    }
    #[cfg(target_os = "macos")]
    {
        let bundle = crate::macos_app_bundle_from_binary(&exe)
            .context("请从已安装的 TokenVane.app 启动。")?;
        macos(&bundle, info, bytes)
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        let _ = (exe, info, bytes);
        Err(anyhow!("此系统请手动安装。"))
    }
}

// Extract only approved regular files to a new, private staging directory.
// No links, absolute paths, alternate streams or unbounded decompression.
pub(super) fn unpack(
    bytes: &[u8],
    prefix: &str,
    stage: &Path,
    allow: impl Fn(&str) -> bool,
) -> Result<()> {
    let mut zip = ZipArchive::new(Cursor::new(bytes))?;
    let mut left = MAX_UNPACKED;
    for i in 0..zip.len() {
        let mut entry = zip.by_index(i)?;
        ensure!(
            entry.enclosed_name().is_some()
                && !entry.name().contains(['\\', ':'])
                && !entry.is_symlink(),
            "安装包包含不安全的路径。"
        );
        if entry.is_dir() {
            continue;
        }
        let Some(relative) = entry.name().strip_prefix(prefix) else {
            continue;
        };
        ensure!(
            allow(relative) && !relative.split('/').any(|s| matches!(s, "" | "." | "..")),
            "安装包包含未识别的文件。"
        );
        let target = stage.join(relative);
        fs::create_dir_all(target.parent().context("无效路径")?)?;
        let mut file = fs::File::create_new(&target)?;
        let size = entry.size();
        left = left.checked_sub(size).context("安装包解压后过大。")?;
        ensure!(
            io::copy(&mut entry.by_ref().take(size + 1), &mut file)? == size,
            "解压不完整。"
        );
        #[cfg(target_os = "macos")]
        {
            use std::os::unix::fs::PermissionsExt;
            file.set_permissions(fs::Permissions::from_mode(
                entry.unix_mode().unwrap_or(0o644) & 0o755,
            ))?;
        }
        file.sync_all()?;
    }
    Ok(())
}

fn stage_in(dir: &Path) -> Result<tempfile::TempDir> {
    tempfile::Builder::new()
        .prefix(".tokenvane-backup-")
        .tempdir_in(dir)
        .context("程序目录不可写，请将 TokenVane 放在可写目录或手动安装。")
}

// Keep staging on the same volume. If the OS refuses a rename (locked DLL,
// permissions, etc.), undo every completed move in reverse order.
pub(super) fn swap(dir: tempfile::TempDir, items: &[(PathBuf, PathBuf)]) -> Result<()> {
    let backup = dir.path().join("previous");
    fs::create_dir(&backup)?;
    let mut moves = Vec::new();
    for (new, current) in items {
        ensure!(new.exists(), "更新包缺少文件。");
        if let Ok(meta) = fs::symlink_metadata(current) {
            ensure!(
                !meta.is_symlink() && meta.is_dir() == new.is_dir(),
                "安装目标类型异常。"
            );
            let root = dir.path().parent().context("无效的备份路径")?;
            let saved = backup.join(current.strip_prefix(root)?);
            fs::create_dir_all(saved.parent().context("无效的备份目录")?)?;
            moves.push((current.clone(), saved));
        }
        moves.push((new.clone(), current.clone()));
    }
    for (i, (from, to)) in moves.iter().enumerate() {
        if let Err(error) = fs::rename(from, to) {
            let mut recovered = true;
            for (a, b) in moves[..i].iter().rev() {
                if fs::rename(b, a).is_err() {
                    recovered = false;
                }
            }
            if !recovered {
                let saved = dir.keep();
                return Err(anyhow!(
                    "无法完整回滚，请保留当前程序并检查备份 {}。{error}",
                    saved.display()
                ));
            }
            return Err(anyhow!(
                "替换失败，已恢复原文件。请检查目录权限或文件占用。{error}"
            ));
        }
    }
    let _ = dir.keep();
    Ok(())
}

#[cfg(any(target_os = "windows", test))]
pub(super) fn windows(root: &Path, info: &ReadyUpdate, bytes: &[u8]) -> Result<()> {
    use sha2::{Digest, Sha256};
    const FILES: &[&str] = &[
        "WebView2Loader.dll",
        "liblzma-5.dll",
        "LICENSE",
        "THIRD_PARTY_NOTICES.md",
        "使用说明.txt",
        "api-tools/api_usage_proxy.py",
        "api-tools/remote_usage_collector.py",
        "build-manifest.json",
        "TokenVane.exe",
    ];
    let old = root.join("TokenVane.exe");
    ensure!(
        old.is_file() && root.join("build-manifest.json").is_file(),
        "当前目录缺少便携版清单，请完整解压后重试。"
    );
    let dir = stage_in(root)?;
    let stage = dir.path().join("next");
    unpack(bytes, "TokenVane/", &stage, |name| {
        FILES.contains(&name) || name == "CHANGELOG.md"
    })?;
    let manifest: serde_json::Value =
        serde_json::from_slice(&fs::read(stage.join("build-manifest.json"))?)?;
    let exe = fs::read(stage.join("TokenVane.exe"))?;
    let hash = format!("{:X}", Sha256::digest(&exe));
    let pointer = exe.get(60..64).context("无效的 Windows 程序")?;
    let pe = u32::from_le_bytes(pointer.try_into()?) as usize;
    ensure!(
        exe.get(pe..pe + 6) == Some(b"PE\0\0\x64\x86"),
        "Windows 程序架构不匹配。"
    );
    ensure!(
        manifest["version"] == info.version && manifest["sha256"] == hash && exe.starts_with(b"MZ"),
        "便携版清单、文件或版本不匹配。"
    );
    let tools = root.join("api-tools");
    if !tools.exists() {
        fs::create_dir(&tools)?;
    }
    ensure!(
        fs::canonicalize(&tools)? == fs::canonicalize(root)?.join("api-tools"),
        "采集工具目录指向程序目录以外。"
    );
    let mut files = FILES.to_vec();
    if stage.join("CHANGELOG.md").exists() {
        files.insert(0, "CHANGELOG.md");
    }
    let items = files
        .iter()
        .map(|name| (stage.join(name), root.join(name)))
        .collect::<Vec<_>>();
    swap(dir, &items)
}

#[cfg(target_os = "macos")]
pub(super) fn macos(bundle: &Path, info: &ReadyUpdate, bytes: &[u8]) -> Result<()> {
    use std::process::Command;
    let parent = bundle.parent().context("无效的应用路径")?;
    ensure!(
        !bundle.to_string_lossy().contains("/AppTranslocation/"),
        "请将应用移到应用程序目录后再更新。"
    );
    let dir = stage_in(parent)?;
    let stage = dir.path().join("TokenVane.app");
    let prefix = format!("{}/TokenVane.app/", info.name.trim_end_matches(".zip"));
    unpack(bytes, &prefix, &stage, |name| name.starts_with("Contents/"))?;
    let value = |key: &str| -> Result<String> {
        let output = Command::new("/usr/libexec/PlistBuddy")
            .arg("-c")
            .arg(format!("Print {key}"))
            .arg(stage.join("Contents/Info.plist"))
            .output()?;
        ensure!(output.status.success(), "无法读取更新包身份。");
        Ok(String::from_utf8(output.stdout)?.trim().to_string())
    };
    ensure!(
        value("CFBundleIdentifier")? == "com.tokenvane.desktop"
            && value("CFBundleShortVersionString")? == info.version,
        "应用标识或版本不匹配。"
    );
    let binary = value("CFBundleExecutable")?;
    ensure!(
        binary == "cc-switch" || binary == "TokenVane",
        "未知的主程序。"
    );
    let arch = if cfg!(target_arch = "aarch64") {
        "arm64"
    } else {
        "x86_64"
    };
    ensure!(
        Command::new("/usr/bin/lipo")
            .arg(stage.join("Contents/MacOS").join(binary))
            .args(["-verify_arch", arch])
            .status()?
            .success(),
        "Mac 芯片架构不匹配。"
    );
    ensure!(
        Command::new("/usr/bin/codesign")
            .args(["--verify", "--deep", "--strict"])
            .arg(&stage)
            .status()?
            .success(),
        "应用签名校验失败。"
    );
    swap(dir, &[(stage, bundle.to_path_buf())])
}
