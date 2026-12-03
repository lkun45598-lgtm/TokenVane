//! Copy usage metadata once; never alter the previous application's files.
use std::{fs, io, path::Path};

fn copy_missing(source: &Path, destination: &Path) -> io::Result<()> {
    let metadata = fs::symlink_metadata(source)?;
    if metadata.file_type().is_symlink() { return Ok(()); }
    if metadata.is_dir() {
        fs::create_dir_all(destination)?;
        for entry in fs::read_dir(source)? {
            let entry = entry?;
            copy_missing(&entry.path(), &destination.join(entry.file_name()))?;
        }
    } else if metadata.is_file() && !destination.exists() {
        fs::copy(source, destination)?;
    }
    Ok(())
}

pub fn import_legacy_usage() -> io::Result<()> {
    let destination = super::workspace_sources::data_root();
    fs::create_dir_all(&destination)?;
    let marker = destination.join("legacy-import-v1.json");
    if marker.exists() { return Ok(()); }
    // A fixture must never read personal data.
    if std::env::var_os("CC_SWITCH_TEST_HOME").is_some()
        || std::env::var_os("CODEX_USAGE_TEST_DATA_DIR").is_some() {
        return Ok(());
    }
    let source = dirs::data_dir().unwrap_or_default().join("com.ccusage.codex.desktop");
    let mut copied = Vec::new();
    for name in ["remote-usage-v1", "estimate-rates-v1.json", "estimate-local-v1.json",
        "workspace-sources-v1.json", "estimate-deepseek-v1.json", "estimate-claude-v1.json",
        "workspace-api-cache-v1.json", "antigravity-quota-v1.json", "claude-quota-v1", "deepseek-api-key.dpapi.json"] {
        let path = source.join(name);
        if path.exists() {
            copy_missing(&path, &destination.join(name))?;
            copied.push(name);
        }
    }
    let report = serde_json::json!({"version":1,"source":source,"copied":copied,
        "importedAt":chrono::Utc::now().to_rfc3339()});
    fs::write(marker, serde_json::to_vec_pretty(&report)?)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn tokenvane_import_preserves_source_and_newer_destination() {
        let temp = tempfile::tempdir().unwrap();
        let source = temp.path().join("old");
        let target = temp.path().join("new");
        fs::create_dir_all(source.join("remote")).unwrap();
        fs::create_dir_all(&target).unwrap();
        fs::write(source.join("rates.json"), "old rates").unwrap();
        fs::write(source.join("remote/records.json"), "retained records").unwrap();
        fs::write(target.join("rates.json"), "new rates").unwrap();
        copy_missing(&source, &target).unwrap();
        copy_missing(&source, &target).unwrap();
        assert_eq!(fs::read_to_string(target.join("rates.json")).unwrap(), "new rates");
        assert_eq!(fs::read_to_string(target.join("remote/records.json")).unwrap(), "retained records");
        assert_eq!(fs::read_to_string(source.join("rates.json")).unwrap(), "old rates");
    }
}
