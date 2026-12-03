"""Adapt the optional Tauri 2.10 test constructor to tauri-utils 2.11 defaults.

Only the local Cargo cache's mock constructor is changed; production code is not.
"""
from pathlib import Path
import os

cargo_home = Path(os.environ.get("CARGO_HOME", Path.home() / ".cargo"))
matches = list((cargo_home / "registry/src").glob("*/tauri-2.10.3/src/test/mod.rs"))
if len(matches) != 1:
    raise SystemExit("Expected exactly one cached tauri 2.10.3 mock constructor")
path = matches[0]
source = path.read_text(encoding="utf-8")
if "android_tauri_protocol_hostname: Default::default()," not in source:
    needle = "        enable_gtk_app_id: false,"
    if source.count(needle) != 1:
        raise SystemExit("Unexpected mock constructor; no changes made")
    source = source.replace(
        needle,
        needle + "\n        android_tauri_protocol_hostname: Default::default(),"
        + "\n        app_directories_override: Default::default(),",
        1,
    )
    path.write_text(source, encoding="utf-8")
print("Tauri optional native test constructor ready")
