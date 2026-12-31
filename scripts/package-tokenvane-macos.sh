#!/bin/bash
set -euo pipefail

[[ "$(uname -s)" == Darwin ]] || { echo 'This script must run on macOS.' >&2; exit 1; }
repo="$(cd -- "$(dirname -- "$0")/.." && pwd)"
cd "$repo"
target="${1:-}"
if [[ -z "$target" ]]; then
  case "$(uname -m)" in arm64) target=aarch64-apple-darwin;; x86_64) target=x86_64-apple-darwin;; esac
fi
case "$target" in
  aarch64-apple-darwin) arch=arm64; native_arch=arm64;;
  x86_64-apple-darwin) arch=x64; native_arch=x86_64;;
  *) echo 'Choose aarch64-apple-darwin or x86_64-apple-darwin.' >&2; exit 1;;
esac
version="$(node -p 'JSON.parse(require("fs").readFileSync("src-tauri/tauri.conf.json","utf8")).version')"
base="TokenVane-${version}-macOS-${arch}"
output="${TOKENVANE_MAC_OUTPUT_DIR:-$repo/dist-macos}"
mkdir -p "$output"
for suffix in zip dmg sha256; do
  [[ ! -e "$output/$base.$suffix" ]] || { echo "Preserve the existing $base.$suffix and use another output directory." >&2; exit 1; }
done
stage="$output/$base"
[[ ! -e "$stage" ]] || { echo 'Staging directory already exists; choose another output directory.' >&2; exit 1; }

# Development builds are explicitly ad-hoc signed. Release signing is opt-in.
export APPLE_SIGNING_IDENTITY="${APPLE_SIGNING_IDENTITY:--}"
if [[ "${TOKENVANE_SIGNED_RELEASE:-0}" == 1 && "$APPLE_SIGNING_IDENTITY" == '-' ]]; then
  echo 'A Developer ID identity is required for a signed release.' >&2; exit 1
fi
if [[ "$APPLE_SIGNING_IDENTITY" == '-' ]]; then
  # Tauri treats an existing empty certificate variable as an import request.
  # An ad-hoc build must not enter certificate import or notarization at all.
  unset APPLE_CERTIFICATE APPLE_CERTIFICATE_PASSWORD APPLE_ID APPLE_PASSWORD APPLE_TEAM_ID
fi
pnpm tauri build --target "$target" --bundles app,dmg
bundle="$repo/src-tauri/target/$target/release/bundle"
app="$bundle/macos/TokenVane.app"
[[ -d "$app" ]] || { echo 'Expected TokenVane.app was not produced.' >&2; exit 1; }
identifier="$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$app/Contents/Info.plist")"
binary="$(/usr/libexec/PlistBuddy -c 'Print CFBundleExecutable' "$app/Contents/Info.plist")"
[[ "$identifier" == com.tokenvane.desktop ]] || { echo 'Application storage identity changed.' >&2; exit 1; }
[[ "$(/usr/bin/lipo -archs "$app/Contents/MacOS/$binary")" == "$native_arch" ]] || { echo 'Unexpected application architecture.' >&2; exit 1; }
/usr/bin/codesign --verify --deep --strict "$app"
if [[ "${TOKENVANE_SIGNED_RELEASE:-0}" == 1 ]]; then
  /usr/bin/xcrun stapler validate "$app"
  /usr/sbin/spctl --assess --type execute "$app"
fi

dmgs=()
while IFS= read -r path; do dmgs+=("$path"); done < <(/usr/bin/find "$bundle/dmg" -maxdepth 1 -type f -name "TokenVane_${version}_*.dmg")
[[ "${#dmgs[@]}" == 1 ]] || { echo 'Expected exactly one matching disk image.' >&2; exit 1; }
mkdir -p "$stage/api-tools"
/usr/bin/ditto "$app" "$stage/TokenVane.app"
cp "$repo/LICENSE" "$stage/LICENSE.txt"
cat > "$stage/使用说明.md" <<'EOF'
# TokenVane · macOS

将 TokenVane.app 拖入“应用程序”后再打开。从 8.0.1 或更早版本升级，先退出旧版再手动替换。账号、配置和用量在 `~/.tokenvane`。

独立版的配置和备份可从“客户端管理 → 独立配置库”打开。升级前请备份 `~/.tokenvane`、`~/.tokenvane-studio` 和客户端配置。两个库都能修改客户端配置，请勿同时运行两个版本。

在“设置 → 关于”检查更新或关闭提醒。点击“下载并校验”，再确认“安装并重启”。应用目录需要可写，旧版会备份在旁边的 `.tokenvane-backup-*/previous/`。目录只读时请手动安装。

[使用说明](https://github.com/lkun45598-lgtm/TokenVane#readme) · [下载与更新记录](https://github.com/lkun45598-lgtm/TokenVane/releases)
EOF
cp "$repo/THIRD_PARTY_NOTICES.md" "$stage/THIRD_PARTY_NOTICES.md"
cp "$repo/scripts/api_usage_proxy.py" "$repo/scripts/remote_usage_collector.py" "$stage/api-tools/"
/usr/bin/ditto -c -k --sequesterRsrc --keepParent "$stage" "$output/$base.zip"
cp "${dmgs[0]}" "$output/$base.dmg"
/usr/bin/hdiutil verify "$output/$base.dmg"
(cd "$output" && /usr/bin/shasum -a 256 "$base.zip" "$base.dmg" > "$base.sha256")
python3 scripts/verify-macos-distribution.py "$app" "$target" "$output/verification.json"
printf 'Created %s.zip and %s.dmg\n' "$base" "$base"
