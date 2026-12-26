//! TokenVane stable releases. The renderer never supplies a URL, hash or install path.
mod install;
#[cfg(test)]
mod tokenvane_tests;

use crate::sync_utils::MutexExt;
use anyhow::{ensure, Context, Result};
use semver::Version;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::Write,
    path::PathBuf,
    sync::{
        atomic::{AtomicU8, Ordering},
        Mutex,
    },
    time::Duration,
};
use tauri::{AppHandle, Emitter};

const REPO: &str = "lkun45598-lgtm/TokenVane";
const MAX_PACKAGE: u64 = 160 * 1024 * 1024;
const READY_EVENT: &str = "app-update-ready";
const DOWNLOADING: u8 = 1;
const INSTALLING: u8 = 2;
const CHECKING: u8 = 3;
static BUSY: AtomicU8 = AtomicU8::new(0);
static PENDING: Mutex<Option<Package>> = Mutex::new(None);

#[derive(Deserialize)]
struct Release {
    tag_name: String,
    draft: bool,
    prerelease: bool,
    body: Option<String>,
    assets: Vec<Asset>,
}
#[derive(Deserialize)]
struct Asset {
    name: String,
    state: String,
    size: u64,
    digest: Option<String>,
    browser_download_url: String,
}
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReadyUpdate {
    pub version: String,
    notes: String,
    name: String,
    size: u64,
}

#[derive(Clone)]
struct Package {
    info: ReadyUpdate,
    sha256: String,
}
impl Package {
    fn url(&self) -> String {
        format!(
            "https://github.com/{REPO}/releases/download/v{}/{}",
            self.info.version, self.info.name
        )
    }
    fn path(&self) -> PathBuf {
        crate::config::get_app_config_dir()
            .join("updates")
            .join(&self.info.name)
    }
    fn matches(&self, other: &Self) -> bool {
        self.info.version == other.info.version
            && self.sha256 == other.sha256
            && self.info.size == other.info.size
    }
    fn verify(&self, bytes: &[u8]) -> Result<()> {
        ensure!(
            bytes.len() as u64 == self.info.size
                && format!("{:x}", Sha256::digest(bytes)) == self.sha256,
            "SHA-256 校验失败，请重新下载。"
        );
        Ok(())
    }
    fn verified_bytes(&self) -> Result<Vec<u8>> {
        let path = self.path();
        let meta = fs::symlink_metadata(&path)?;
        ensure!(
            meta.is_file() && meta.len() == self.info.size,
            "更新包大小异常，请重新下载。"
        );
        let bytes = fs::read(path)?;
        self.verify(&bytes)?;
        Ok(bytes)
    }
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AutoUpdateStatus {
    supported: bool,
    downloading: bool,
    ready: Option<ReadyUpdate>,
    routing_in_use: bool,
}

fn platform(os: &str, arch: &str) -> Option<&'static str> {
    match (os, arch) {
        ("windows", "x86_64") => Some("Windows-x64"),
        ("macos", "aarch64") => Some("macOS-arm64"),
        ("macos", "x86_64") => Some("macOS-x64"),
        _ => None,
    }
}
fn target() -> Option<&'static str> {
    platform(std::env::consts::OS, std::env::consts::ARCH)
}
pub fn is_portable() -> bool {
    std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.join("portable.ini").is_file()))
        .unwrap_or(false)
}
pub fn ready() -> Option<ReadyUpdate> {
    PENDING.lock_recover().as_ref().map(|p| p.info.clone())
}
pub fn status(routing_in_use: bool) -> AutoUpdateStatus {
    AutoUpdateStatus {
        supported: target().is_some(),
        downloading: BUSY.load(Ordering::Acquire) == DOWNLOADING,
        ready: ready(),
        routing_in_use,
    }
}
fn publish(app: &AppHandle, value: Option<Package>) {
    let info = value.as_ref().map(|p| p.info.clone());
    *PENDING.lock_recover() = value;
    let _ = app.emit(READY_EVENT, info);
    crate::tray::refresh_tray_menu(app);
}
struct Operation;
impl Operation {
    fn begin(kind: u8) -> Result<Self> {
        ensure!(
            BUSY.compare_exchange(0, kind, Ordering::AcqRel, Ordering::Acquire)
                .is_ok(),
            "正在处理另一个更新操作。"
        );
        Ok(Self)
    }
}
impl Drop for Operation {
    fn drop(&mut self) {
        BUSY.store(0, Ordering::Release);
    }
}
pub fn is_installing() -> bool {
    BUSY.load(Ordering::Acquire) == INSTALLING
}

fn select(release: Release, current: &Version, platform: &str) -> Result<Option<Package>> {
    if release.draft || release.prerelease {
        return Ok(None);
    }
    let version = release.tag_name.strip_prefix('v').context("发布标签无效")?;
    let next = Version::parse(version).context("版本号无效")?;
    if !next.pre.is_empty() || !next.build.is_empty() || next <= *current {
        return Ok(None);
    }
    let name = format!("TokenVane-{version}-{platform}.zip");
    let mut matches = release
        .assets
        .into_iter()
        .filter(|a| a.name == name && a.state == "uploaded");
    let asset = matches
        .next()
        .context("该版本暂时没有本机安装包，请稍后再试。")?;
    ensure!(
        matches.next().is_none() && (1..=MAX_PACKAGE).contains(&asset.size),
        "安装包信息异常。"
    );
    let hash = asset
        .digest
        .as_deref()
        .and_then(|s| s.strip_prefix("sha256:"))
        .filter(|s| s.len() == 64 && s.bytes().all(|b| b.is_ascii_hexdigit()))
        .context("发布包缺少 SHA-256，无法自动安装。")?;
    let info = ReadyUpdate {
        version: version.into(),
        name,
        size: asset.size,
        notes: release
            .body
            .unwrap_or_default()
            .chars()
            .take(3000)
            .collect(),
    };
    let package = Package {
        info,
        sha256: hash.to_ascii_lowercase(),
    };
    ensure!(
        package.url() == asset.browser_download_url,
        "安装包来源不匹配。"
    );
    Ok(Some(package))
}
fn client() -> Result<reqwest::Client> {
    Ok(reqwest::Client::builder()
        .https_only(true)
        .connect_timeout(Duration::from_secs(12))
        .user_agent("TokenVane-Desktop")
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            let url = attempt.url();
            if attempt.previous().len() < 5
                && url.scheme() == "https"
                && matches!(
                    url.host_str(),
                    Some(
                        "release-assets.githubusercontent.com"
                            | "objects.githubusercontent.com"
                            | "github.com"
                    )
                )
            {
                attempt.follow()
            } else {
                attempt.error("unexpected release redirect")
            }
        }))
        .build()?)
}
async fn latest(app: &AppHandle) -> Result<Option<Package>> {
    let platform = target().context("暂不支持此平台自动更新。")?;
    let mut result = client()?
        .get(format!(
            "https://api.github.com/repos/{REPO}/releases/latest"
        ))
        .header("Accept", "application/vnd.github+json")
        .timeout(Duration::from_secs(25))
        .send()
        .await?
        .error_for_status()?;
    let mut bytes = Vec::new();
    while let Some(chunk) = result.chunk().await? {
        ensure!(bytes.len() + chunk.len() <= 1024 * 1024, "发布信息过大。");
        bytes.extend_from_slice(&chunk);
    }
    select(
        serde_json::from_slice(&bytes)?,
        &app.package_info().version,
        platform,
    )
}
fn error_text(error: anyhow::Error) -> String {
    // Do not include a temporary GitHub CDN URL or its query string in errors.
    if let Some(e) = error.downcast_ref::<reqwest::Error>() {
        return match e.status() {
            Some(code) => format!("GitHub 返回 {code}，请稍后重试。"),
            None => "无法连接 GitHub，请检查网络后重试。".into(),
        };
    }
    format!("{error:#}")
}

#[tauri::command]
pub async fn check_tokenvane_release(app: AppHandle) -> Result<Option<ReadyUpdate>, String> {
    let _guard = Operation::begin(CHECKING).map_err(error_text)?;
    let release = latest(&app).await.map_err(error_text)?;
    // A previous run may have downloaded the ZIP. Only restore its install action
    // after checking today's release metadata and hashing the file again.
    let candidate = release.clone();
    let cached = tauri::async_runtime::spawn_blocking(move || {
        candidate.filter(|pkg| pkg.path().is_file() && pkg.verified_bytes().is_ok())
    })
    .await
    .map_err(|err| err.to_string())?;
    if cached.is_some() || ready().is_some() {
        publish(&app, cached);
    }
    Ok(release.map(|p| p.info))
}

#[tauri::command]
pub fn show_update_package(app: AppHandle) -> Result<(), String> {
    let dir = crate::config::get_app_config_dir().join("updates");
    if !dir.is_dir() {
        return Err("没有已下载的安装包".into());
    }
    crate::host_open::open_path(&app, &dir)
}

async fn download(app: &AppHandle, package: &Package) -> Result<()> {
    let path = package.path();
    let dir = path.parent().context("更新目录不可用")?;
    fs::create_dir_all(dir)?;
    if path.exists() && package.verified_bytes().is_ok() {
        return Ok(());
    }
    let mut temp = tempfile::NamedTempFile::new_in(dir)?;
    let mut response = client()?
        .get(package.url())
        .timeout(Duration::from_secs(300))
        .send()
        .await?
        .error_for_status()?;
    let mut total = 0u64;
    let mut progress = 0;
    let mut hash = Sha256::new();
    while let Some(chunk) = response.chunk().await? {
        total += chunk.len() as u64;
        ensure!(total <= package.info.size, "安装包超过公布大小。");
        hash.update(&chunk);
        temp.write_all(&chunk)?;
        if total - progress >= 256 * 1024 || total == package.info.size {
            progress = total;
            let _ = app.emit(
                "update-download-progress",
                serde_json::json!({"downloaded":total,"total":package.info.size}),
            );
        }
    }
    ensure!(
        total == package.info.size && format!("{:x}", hash.finalize()) == package.sha256,
        "下载未完成或 SHA-256 校验失败。"
    );
    temp.as_file().sync_all()?;
    temp.persist(&path).map_err(|err| err.error)?;
    Ok(())
}

pub async fn download_latest(app: &AppHandle, version: &str) -> Result<ReadyUpdate, String> {
    let _guard = Operation::begin(DOWNLOADING).map_err(error_text)?;
    let package = latest(app)
        .await
        .map_err(error_text)?
        .filter(|p| p.info.version == version)
        .ok_or("版本已变更或已撤回，请重新检查。")?;
    download(app, &package).await.map_err(error_text)?;
    let info = package.info.clone();
    publish(app, Some(package));
    Ok(info)
}

pub async fn install_ready(app: AppHandle, version: &str) -> Result<bool, String> {
    let _guard = Operation::begin(INSTALLING).map_err(error_text)?;
    let selected = PENDING
        .lock_recover()
        .clone()
        .filter(|p| p.info.version == version)
        .ok_or("请先下载并校验此版本。")?;
    if !latest(&app)
        .await
        .map_err(error_text)?
        .is_some_and(|p| p.matches(&selected))
    {
        publish(&app, None);
        return Ok(false);
    }
    let result = tauri::async_runtime::spawn_blocking(move || {
        let bytes = selected.verified_bytes().context("请重新下载更新包")?;
        install::replace(&selected.info, &bytes)
    })
    .await
    .map_err(|e| e.to_string())?;
    if let Err(error) = result {
        publish(&app, None);
        return Err(error_text(error));
    }
    crate::save_window_state_before_exit(&app);
    crate::cleanup_before_exit(&app).await;
    crate::restart_process(&app)
}
