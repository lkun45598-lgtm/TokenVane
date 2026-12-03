use std::path::PathBuf;
pub fn default_codex_home() -> PathBuf {
    std::env::var_os("CODEX_HOME").map(PathBuf::from)
        .unwrap_or_else(|| dirs::home_dir().unwrap_or_default().join(".codex"))
}
