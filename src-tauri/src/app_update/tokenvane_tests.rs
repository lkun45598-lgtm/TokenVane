use super::*;
use std::io::Cursor;
use zip::{write::SimpleFileOptions, ZipWriter};

fn release() -> Release {
    let name = "TokenVane-8.10.1-Windows-x64.zip";
    Release {
        tag_name: "v8.10.1".into(),
        draft: false,
        prerelease: false,
        body: Some("Test".into()),
        assets: vec![Asset {
            name: name.into(),
            state: "uploaded".into(),
            size: 3,
            digest: Some(format!("sha256:{:x}", Sha256::digest(b"abc"))),
            browser_download_url: format!(
                "https://github.com/{REPO}/releases/download/v8.10.1/{name}"
            ),
        }],
    }
}
fn pick(r: Release) -> Result<Option<Package>> {
    select(r, &Version::new(8, 9, 0), "Windows-x64")
}

#[test]
fn selects_only_newer_stable_releases_for_supported_architectures() {
    assert_eq!(platform("windows", "x86_64"), Some("Windows-x64"));
    assert_eq!(platform("macos", "aarch64"), Some("macOS-arm64"));
    assert_eq!(platform("macos", "x86_64"), Some("macOS-x64"));
    assert!(platform("linux", "x86_64").is_none());
    assert_eq!(pick(release()).unwrap().unwrap().info.version, "8.10.1");
    for tag in ["v8.9.0", "v8.8.9", "v9.0.0-beta.1", "v9.0.0+build"] {
        let mut r = release();
        r.tag_name = tag.into();
        assert!(pick(r).unwrap().is_none());
    }
    let mut r = release();
    r.draft = true;
    assert!(pick(r).unwrap().is_none());
    let mut r = release();
    r.prerelease = true;
    assert!(pick(r).unwrap().is_none());
    for platform in ["macOS-arm64", "macOS-x64"] {
        assert!(select(release(), &Version::new(8, 9, 0), platform).is_err());
        let mut r = release();
        for a in &mut r.assets {
            a.name = a.name.replace("Windows-x64", platform);
            a.browser_download_url = a.browser_download_url.replace("Windows-x64", platform);
        }
        assert!(select(r, &Version::new(8, 9, 0), platform)
            .unwrap()
            .is_some());
    }
}

#[test]
fn rejects_incomplete_untrusted_or_mismatched_assets() {
    let mut r = release();
    r.assets[0].digest = None;
    assert!(pick(r).is_err());
    let mut r = release();
    r.assets[0].browser_download_url = "https://example.org/file.zip".into();
    assert!(pick(r).is_err());
    let mut r = release();
    r.assets[0].size = MAX_PACKAGE + 1;
    assert!(pick(r).is_err());
    let mut r = release();
    r.assets[0].state = "new".into();
    assert!(pick(r).is_err());
    let mut r = release();
    r.tag_name = "v8.10.1/../".into();
    assert!(pick(r).is_err());
    let p = pick(release()).unwrap().unwrap();
    assert!(p.verify(b"abc").is_ok());
    assert!(p.verify(b"abd").is_err());
    assert!(p.verify(b"ab").is_err());
}

fn archive(items: &[(&str, &[u8])]) -> Vec<u8> {
    let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
    for &(name, bytes) in items {
        zip.start_file(name, SimpleFileOptions::default()).unwrap();
        zip.write_all(bytes).unwrap();
    }
    zip.finish().unwrap().into_inner()
}

#[test]
fn unpacks_regular_files_only_in_the_requested_bundle() {
    let temp = tempfile::tempdir().unwrap();
    for name in [
        "TokenVane/../other",
        "TokenVane/escape:stream",
        "TokenVane/a\\b",
        "/rooted",
        "TokenVane/unknown",
    ] {
        assert!(install::unpack(
            &archive(&[(name, b"bad")]),
            "TokenVane/",
            temp.path(),
            |_| false
        )
        .is_err());
    }
    assert!(install::unpack(b"bad", "TokenVane/", temp.path(), |_| true).is_err());
    assert_eq!(temp.path().read_dir().unwrap().count(), 0);
}

#[test]
fn failed_swap_restores_every_previously_replaced_file() {
    let root = tempfile::tempdir().unwrap();
    let stage = tempfile::tempdir_in(root.path()).unwrap();
    let old = root.path().join("app");
    let new = stage.path().join("new");
    let extra = stage.path().join("extra");
    fs::write(&old, b"old").unwrap();
    fs::write(&new, b"new").unwrap();
    fs::write(&extra, b"extra").unwrap();
    let unavailable = root.path().join("absent/other");
    assert!(install::swap(stage, &[(new, old.clone()), (extra, unavailable)]).is_err());
    assert_eq!(fs::read(old).unwrap(), b"old");
}

#[test]
fn windows_install_checks_manifest_and_preserves_user_files_and_previous_release() {
    let root = tempfile::tempdir().unwrap();
    let exe = root.path().join("TokenVane.exe");
    let user = root.path().join("user.txt");
    fs::write(&exe, b"old").unwrap();
    fs::write(root.path().join("build-manifest.json"), b"{}").unwrap();
    fs::write(&user, b"untouched").unwrap();
    let mut binary = [0; 100];
    binary[..2].copy_from_slice(b"MZ");
    binary[60] = 64;
    binary[64..70].copy_from_slice(b"PE\0\0\x64\x86");
    let manifest =
        serde_json::json!({"version":"8.10.1","sha256":format!("{:X}",Sha256::digest(binary))})
            .to_string();
    let bytes = archive(&[
        ("TokenVane/TokenVane.exe", &binary),
        ("TokenVane/build-manifest.json", manifest.as_bytes()),
        ("TokenVane/LICENSE", b"MIT"),
        ("TokenVane/使用说明.txt", b"notes"),
        ("TokenVane/THIRD_PARTY_NOTICES.md", b"credits"),
        ("TokenVane/WebView2Loader.dll", b"runtime"),
        ("TokenVane/liblzma-5.dll", b"runtime"),
        ("TokenVane/api-tools/api_usage_proxy.py", b"1"),
        ("TokenVane/api-tools/remote_usage_collector.py", b"2"),
    ]);
    let mut info = pick(release()).unwrap().unwrap().info;
    info.version = "8.10.2".into();
    assert!(install::windows(root.path(), &info, &bytes).is_err());
    assert_eq!(fs::read(&exe).unwrap(), b"old");
    info.version = "8.10.1".into();
    install::windows(root.path(), &info, &bytes).unwrap();
    assert_eq!(fs::read(exe).unwrap(), binary);
    assert_eq!(fs::read(user).unwrap(), b"untouched");
    let previous = root
        .path()
        .read_dir()
        .unwrap()
        .flatten()
        .map(|p| p.path().join("previous/TokenVane.exe"))
        .find(|p| p.exists())
        .unwrap();
    assert_eq!(fs::read(previous).unwrap(), b"old");
}

#[cfg(target_os = "macos")]
#[test]
#[ignore = "requires the signed distribution ZIP, produced after native tests"]
fn install_macos_distribution() {
    let path = PathBuf::from(std::env::var_os("TOKENVANE_TEST_MAC_ZIP").unwrap());
    let info = ReadyUpdate {
        name: path.file_name().unwrap().to_str().unwrap().to_owned(),
        version: env!("CARGO_PKG_VERSION").to_owned(),
        notes: String::new(),
        size: fs::metadata(&path).unwrap().len(),
    };
    let root = tempfile::tempdir().unwrap();
    let bundle = root.path().join("TokenVane.app");
    fs::create_dir(&bundle).unwrap();
    fs::write(bundle.join("previous-release"), b"old").unwrap();
    install::macos(&bundle, &info, &fs::read(path).unwrap()).unwrap();
    assert!(bundle.join("Contents/Info.plist").is_file());
    // Check the replaced bundle with the same startup test used for the DMG.
    let target = format!("{}-apple-darwin", std::env::consts::ARCH);
    let smoke =
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../scripts/verify-macos-distribution.py");
    assert!(std::process::Command::new("python3")
        .arg(smoke)
        .arg(&bundle)
        .arg(target)
        .arg(root.path().join("verification.json"))
        .status()
        .unwrap()
        .success());
    assert!(root.path().read_dir().unwrap().flatten().any(|entry| entry
        .path()
        .join("previous/TokenVane.app/previous-release")
        .is_file()));
}
