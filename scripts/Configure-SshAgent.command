#!/bin/bash
set -euo pipefail

echo 'TokenVane SSH 首次配置'
echo '密钥口令由 macOS ssh-add 读取，并由系统钥匙串保存。'
echo

if [[ -z "${SSH_AUTH_SOCK:-}" ]]; then
  export SSH_AUTH_SOCK="$(/bin/launchctl getenv SSH_AUTH_SOCK)"
fi
agent_code=0
/usr/bin/ssh-add -l >/dev/null 2>&1 || agent_code=$?
if [[ "$agent_code" -gt 1 ]]; then
  echo '无法连接系统 SSH 代理。请在本机登录会话的终端中重试。'
  read -r -p '按回车键关闭…' _
  exit 1
fi

# Restore keys already saved by this user, without asking for their passphrases.
/usr/bin/ssh-add --apple-load-keychain >/dev/null 2>&1 || true
list="$(cd -- "$(dirname -- "$0")" && pwd)/ssh-key-paths.txt"
if [[ -f "$list" ]]; then
  while IFS= read -r key || [[ -n "$key" ]]; do
    [[ -z "$key" ]] && continue
    [[ -f "$key" ]] || continue
    /usr/bin/ssh-add --apple-use-keychain "$key"
  done < "$list"
fi

if /usr/bin/ssh-add -l >/dev/null 2>&1; then
  echo
  echo '配置完成。返回 TokenVane，点击“重新检查代理”并启用自动同步。'
else
  echo '未找到可用私钥。请在 TokenVane 服务器连接设置中填写自己的私钥路径后重试。'
fi
read -r -p '按回车键关闭…' _
