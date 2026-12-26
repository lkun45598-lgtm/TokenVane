"""Inspect and launch the actual packaged macOS executable in an isolated home."""
from pathlib import Path
import json
import os
import plistlib
import subprocess
import sys
import tempfile
import time

app, target, output = Path(sys.argv[1]), sys.argv[2], Path(sys.argv[3])
config = Path(__file__).resolve().parents[1] / "src-tauri/tauri.conf.json"
expected_version = json.loads(config.read_text(encoding="utf-8"))["version"]
with (app / "Contents/Info.plist").open("rb") as stream:
    info = plistlib.load(stream)
assert info["CFBundleIdentifier"] == "com.tokenvane.desktop"
assert info["CFBundleShortVersionString"] == expected_version
binary = app / "Contents/MacOS" / info["CFBundleExecutable"]
architecture = subprocess.check_output(["lipo", "-archs", str(binary)], text=True).strip()
assert architecture == ("arm64" if target.startswith("aarch64") else "x86_64")
subprocess.run(["codesign", "--verify", "--deep", "--strict", str(app)], check=True)
resources = app / "Contents/Resources"
assert (resources / "LICENSE").is_file()
assert (resources / "THIRD_PARTY_NOTICES.md").is_file()

with tempfile.TemporaryDirectory(prefix="tokenvane-release-") as directory:
    home = Path(directory)
    (home / ".tokenvane").mkdir()
    for name in (".codex/sessions", ".claude/projects"):
        (home / name).mkdir(parents=True)
    (home / ".tokenvane/settings.json").write_text(json.dumps({
        "language": "zh", "firstRunNoticeConfirmed": True, "newLayoutNoticeConfirmed": True,
        "whatsNewSeenVersion": expected_version, "minimizeToTray": False, "officialQuotaManualOnly": True,
    }))
    environment = {**os.environ, "HOME": str(home), "CC_SWITCH_TEST_HOME": str(home),
                   "CODEX_USAGE_TEST_DATA_DIR": str(home / ".tokenvane/usage"),
                   "CODEX_HOME": str(home / ".codex"), "CLAUDE_CONFIG_DIR": str(home / ".claude"),
                   "DSH_HOME": str(home / ".dsh")}
    log = output.parent / "packaged-app-smoke.log"
    with log.open("wb") as stream:
        process = subprocess.Popen([str(binary)], env=environment, stdout=stream, stderr=stream)
        try:
            time.sleep(8)
            assert process.poll() is None, "The packaged application exited during startup"
            assert any((home / ".tokenvane").glob("*.db")), "Isolated application storage was not initialized"
            # This profile is empty. Discovery must not import the user's local sessions.
            for client in ("local", "claude", "deepseek"):
                cache = home / ".tokenvane/usage" / f"estimate-{client}-v1.json"
                if cache.exists():
                    assert not json.loads(cache.read_text())["files"], f"Unexpected {client} records"
            screenshot = output.parent / "packaged-app-smoke.png"
            subprocess.run(["screencapture", "-x", str(screenshot)], check=False)
        finally:
            process.terminate()
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()

report = {"version": expected_version, "identifier": info["CFBundleIdentifier"], "target": target,
          "architecture": architecture, "codesignVerified": True, "notarized": False,
          "licenseResources": True, "packagedAppStartup": True, "isolatedStorage": True}
output.write_text(json.dumps(report, indent=2) + "\n")
print(json.dumps(report))
