# TokenVane macOS

目标：Apple Silicon 与 Intel Mac 具有和 Windows 版一致的用量统计、账号额度、服务器同步和数据源设置。此文档描述实现与验收方式；是否已经通过 macOS 验收，以对应 GitHub Actions 运行结果为准。

## 验收记录

2026-11-30，[原生双架构运行记录](https://github.com/lkun45598-lgtm/TokenVane/actions/runs/46363172818)，验证代码提交 `0a02bd0ea9c2da6d4291c99f165b2da9137f481e`。

- Apple Silicon：macOS 15 原生构建、用量与账号夹具回归、钥匙串隔离、DMG 和签名完整性检查通过；下载后再次核对了 Mach-O arm64 架构和全部校验值。
- Intel：macOS 15 原生构建、用量与账号夹具回归、钥匙串隔离、DMG 和签名完整性检查通过；下载后再次核对了 Mach-O x86_64 架构和全部校验值。
- 两个架构都执行 26 项用量逻辑测试、3 项原生凭据测试，以及 4 组原生桌面回归。跨客户端用例覆盖 Antigravity SQLite、DeepSeek 多段压缩日志和系统 SSH 代理状态。

验证使用合成日志与隔离钥匙串，未使用真实供应商订阅账号，也未在用户自有 Mac 上下载安装或完成首次交互式 SSH 接入。较早 macOS 版本尚未验收。默认产物是 ad-hoc 签名验收包，未经过 Apple 公证。

下载：[Apple Silicon 安装包](https://github.com/lkun45598-lgtm/TokenVane/actions/runs/46363172818/artifacts/15351513105)、[Intel 安装包](https://github.com/lkun45598-lgtm/TokenVane/actions/runs/46363172818/artifacts/15352935200)。每份产物均包含 DMG、ZIP 和 SHA256 文件，需要登录 GitHub。

## 安装包

- Apple Silicon：`TokenVane-7.3.0-macOS-arm64.dmg` 或同名 ZIP。
- Intel：`TokenVane-7.3.0-macOS-x64.dmg` 或同名 ZIP。
- 将 `TokenVane.app` 放入“应用程序”，再打开。配置与缓存位于当前用户的 `~/Library/Application Support/com.ccusage.codex.desktop`。
- ZIP 附带 API 采集工具；DMG 安装的应用也在包内 `Contents/Resources/api-tools` 保留这些工具。只有使用 Python API 采集代理时才需要自行安装 Python 3，桌面主程序不依赖本机 Python。

## 本机与账号接入

自动查找当前用户的 Codex、Claude Code、Antigravity 和 DeepSeek Harness 日志。自定义目录在“数据源”配置；新安装不会带入开发者的账号或服务器。

DeepSeek API Key 由 macOS 系统钥匙串保存，移除时删除对应钥匙串项。仍可使用 `DEEPSEEK_API_KEY` 环境变量或仅本次查询。Windows 原有 DPAPI 文件保持原格式；两个平台的加密凭据不直接复制迁移。

Claude 订阅额度读取当前配置目录对应的 Claude Code 钥匙串项；自定义目录使用独立的目录哈希名称，不沿用其他目录的账号。Claude 自己写入的同目录 `.credentials.json` 作为回退。TokenVane 不修改 Claude 的登录凭据，也不执行登录令牌刷新。macOS 可能要求允许读取钥匙串，请按系统提示操作。

## 服务器首次配置

1. 在“数据源”添加自己的服务器，并在终端核验服务器主机指纹。
2. 点击“配置 SSH 密钥代理”。应用打开 macOS 终端，使用系统 `ssh-add --apple-use-keychain` 配置所选私钥。口令只由系统工具读取，保存在系统钥匙串中。
3. 返回应用重新检查代理，再启用自动同步。软件运行期间每 5 分钟增量采集；退出后停止。

没有手动指定私钥时，首次配置会检查标准的 `~/.ssh/id_ed25519`、`id_rsa` 和 `id_ecdsa`。使用其他私钥的用户应在连接设置中填写本机绝对路径。应用使用 macOS 自带 SSH，并支持从用户 launchd 会话发现代理 socket；不改写用户的全局 SSH 配置。

## GitHub Actions 双架构构建

工作流：`.github/workflows/tokenvane-macos.yml`，在 Actions 中手动运行 `TokenVane macOS`。Apple Silicon 使用 `macos-15` runner，Intel 使用 `macos-15-intel` runner，分别原生编译和运行测试。

每个架构依次执行完整类型检查、用量逻辑测试、隔离钥匙串原生读写测试、原生桌面回归、Claude 用量与额度夹具回归、Antigravity SQLite 与 DeepSeek 压缩日志回归，以及安装包架构、签名和磁盘镜像检查。测试使用专用临时钥匙串与独立账号，不写入使用者的真实密钥。产物包括 DMG、ZIP、SHA256 和原生截图证据；工作流不会自动发布 Release。

默认产生 ad-hoc 签名的开发验收包，不能当作已通过 Apple 公证的正式分发包。正式分发请启用 `sign_release`，并在仓库 Actions Secrets 中配置：

- `APPLE_SIGNING_IDENTITY`
- `APPLE_CERTIFICATE`（导出的 P12 的 Base64）
- `APPLE_CERTIFICATE_PASSWORD`
- `APPLE_ID`
- `APPLE_PASSWORD`（Apple 应用专用密码）
- `APPLE_TEAM_ID`

密钥与证书只交给 GitHub Secrets，不能提交到源码、交接文档或发行包。正式模式会检查公证票据和 Gatekeeper 验证，缺少配置或检查失败时不交付安装包。

开发者也可以在已安装 Node、pnpm、Rust 和 Xcode 命令行工具的 Mac 上运行：

```bash
pnpm install --frozen-lockfile
bash scripts/package-tokenvane-macos.sh aarch64-apple-darwin
# Intel 使用 x86_64-apple-darwin。
```

参考：[Claude Code 身份认证](https://code.claude.com/docs/en/authentication)、[Apple OpenSSH 钥匙串说明](https://developer.apple.com/library/archive/technotes/tn2449/_index.html)、[Tauri macOS 打包](https://v2.tauri.app/distribute/macos-application-bundle/)、[Tauri macOS 签名与公证](https://v2.tauri.app/distribute/sign/macos/)。
