//! Mutations of the registry and live configuration form a single recoverable operation.
use super::{config::get_app_config_dir, tokenvane::private_storage::write};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    fs, io,
    path::{Path, PathBuf},
    sync::Mutex,
};

pub type Result<T = Value> = std::result::Result<T, String>;
static WRITER: Mutex<()> = Mutex::new(());

pub fn read(path: &Path) -> Result<Option<Vec<u8>>> {
    match fs::read(path) {
        Ok(data) => Ok(Some(data)),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(format!("无法读取 {}（{}）", path.display(), e.kind())),
    }
}

pub fn object(path: &Path) -> Result {
    parse_object(path, read(path)?.as_deref())
}
fn parse_object(path: &Path, data: Option<&[u8]>) -> Result {
    let Some(bytes) = data else { return Ok(json!({})) };
    let value: Value = serde_json::from_slice(bytes.strip_prefix(&[239, 187, 191]).unwrap_or(&bytes))
        .map_err(|_| format!("配置格式错误，已保留原文件 {}", path.display()))?;
    if !value.is_object() {
        return Err(format!("预期对象格式 {}", path.display()));
    }
    Ok(value)
}

pub fn bytes(value: &Value) -> Vec<u8> {
    let mut data = serde_json::to_vec_pretty(value).expect("JSON value");
    data.push(b'\n');
    data
}

#[derive(Serialize, Deserialize)]
struct Change {
    path: PathBuf,
    before: Option<String>,
    after: Option<String>,
}
impl Change {
    fn check(&self) -> Result<Option<String>> {
        if let Ok(info) = self.path.symlink_metadata() {
            if !info.is_file() {
                return Err(format!("仅支持普通文件 {}", self.path.display()));
            }
        }
        Ok(read(&self.path)?.map(|b| STANDARD.encode(b)))
    }

    fn apply(&self, rollback: bool) -> Result<()> {
        let (expected, target) = if rollback {
            (&self.after, &self.before)
        } else {
            (&self.before, &self.after)
        };
        let current = self.check()?;
        if &current == target {
            return Ok(());
        }
        if &current != expected {
            return Err(format!("文件已被其他程序修改，保留现场 {}", self.path.display()));
        }
        match target {
            Some(text) => write(&self.path, &STANDARD.decode(text).map_err(|_| "恢复记录已损坏")?),
            None => fs::remove_file(&self.path).map_err(|e| e.to_string()),
        }
    }
}

#[derive(Default)]
pub struct Changes(Vec<Change>);
impl Changes {
    pub fn set(&mut self, path: PathBuf, before: Option<Vec<u8>>, after: Option<Vec<u8>>) -> Result<()> {
        if before == after {
            return Ok(());
        }
        if self.0.iter().any(|change| change.path == path) {
            return Err(format!("同一个文件被请求写入两次 {}", path.display()));
        }
        self.0.push(Change {
            path,
            before: before.map(|b| STANDARD.encode(b)),
            after: after.map(|b| STANDARD.encode(b)),
        });
        Ok(())
    }
    pub fn update_json(&mut self, path: PathBuf, f: impl FnOnce(&mut Value) -> Result<()>) -> Result<()> {
        let before = read(&path)?;
        let mut value = parse_object(&path, before.as_deref())?;
        f(&mut value)?;
        self.set(path, before, Some(bytes(&value)))
    }
    pub fn update_text(&mut self, path: PathBuf, f: impl FnOnce(&str) -> Result<String>) -> Result<()> {
        let before = read(&path)?;
        let old =
            std::str::from_utf8(before.as_deref().unwrap_or_default()).map_err(|_| "文件不是 UTF-8 文本")?;
        let new = f(old)?;
        self.set(path, before, Some(new.into_bytes()))
    }
    fn commit(&self) -> Result<()> {
        if self.0.is_empty() {
            return Ok(());
        }
        for change in &self.0 {
            if change.check()? != change.before {
                return Err(format!("{} 已变化，请重试", change.path.display()));
            }
        }
        let journal = journal_path();
        write(&journal, &serde_json::to_vec(&self.0).map_err(|e| e.to_string())?)?;
        for change in &self.0 {
            if let Err(error) = change.apply(false) {
                recover().map_err(|e| format!("{error}。回滚中止，保留恢复记录。{e}"))?;
                return Err(error);
            }
        }
        fs::remove_file(journal).map_err(|e| e.to_string())
    }
}

fn journal_path() -> PathBuf {
    get_app_config_dir().join("pending-write.json")
}
fn library_path() -> PathBuf {
    get_app_config_dir().join("library-v1.json")
}

pub fn recover() -> Result<()> {
    let journal = journal_path();
    if let Some(raw) = read(&journal)? {
        let changes: Vec<Change> = serde_json::from_slice(&raw).map_err(|_| "无法读取上次保存的恢复记录")?;
        for change in changes.iter().rev() {
            change.apply(true)?
        }
        fs::remove_file(journal).map_err(|e| e.to_string())?;
    }
    Ok(())
}
pub fn inspect<T>(f: impl FnOnce(&Value) -> Result<T>) -> Result<T> {
    let _lock = WRITER.lock().map_err(|_| "请重启后核对配置")?;
    recover()?;
    f(&object(&library_path())?)
}
fn validate_library(value: &Value) -> Result<()> {
    for field in [
        "providers",
        "profiles",
        "accounts",
        "defaults",
        "selected",
        "mcp",
        "prompts",
        "skills",
        "removedSkills",
        "queues",
        "takeover",
        "proxy",
    ] {
        let Some(group) = value.get(field) else { continue };
        let entries = group
            .as_object()
            .ok_or_else(|| format!("配置库格式错误 {field}"))?;
        for item in entries.values() {
            let valid = match field {
                "proxy" => true,
                "selected" | "defaults" => item.is_null() || item.is_string(),
                "queues" => item.is_array(),
                _ => item.is_object(),
            };
            if !valid {
                return Err(format!("配置库条目损坏 {field}"));
            }
        }
    }
    Ok(())
}
pub fn edit<T>(f: impl FnOnce(&mut Value, &mut Changes) -> Result<T>) -> Result<T> {
    let _lock = WRITER.lock().map_err(|_| "请重启后核对配置")?;
    recover()?;
    let path = library_path();
    let old = read(&path)?;
    let mut library = parse_object(&path, old.as_deref())?;
    validate_library(&library)?;
    let mut changes = Changes::default();
    let result = f(&mut library, &mut changes)?;
    validate_library(&library)?;
    changes.set(path, old, Some(bytes(&library)))?;
    changes.commit()?;
    Ok(result)
}
pub fn key<'a>(value: &'a Value, field: &str) -> Result<&'a str> {
    value[field]
        .as_str()
        .filter(|s| !s.trim().is_empty())
        .ok_or_else(|| format!("缺少字段 {field}"))
}
pub fn remove(map: &mut Value, name: &str) -> Result {
    map.as_object_mut()
        .and_then(|m| m.remove(name))
        .ok_or_else(|| format!("未找到 {name}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn racing_writer_is_never_overwritten() {
        let root = tempfile::tempdir().unwrap();
        let file = root.path().join("a.json");
        fs::write(&file, b"old").unwrap();
        let mut changes = Changes::default();
        changes
            .set(file.clone(), Some(b"old".to_vec()), Some(b"new".to_vec()))
            .unwrap();
        fs::write(&file, b"changed").unwrap();
        assert!(changes.commit().is_err());
        assert_eq!(fs::read(file).unwrap(), b"changed");
    }
}
