# TokenVane 8

先看懂 AI 用量、估算费用和账号额度，再按需管理客户端。

TokenVane 将本机、SSH 服务器和已接入 API 日志的用量汇集到一个桌面应用。8.0 使用 CC Switch 的客户端管理底座，保留 TokenVane 的跨设备统计，并补充每日活动热力图、统一配色、客户端品牌图标和 Codex 登录账号一键切换。

## 下载

| 平台 | 安装包 |
| --- | --- |
| Windows x64 | [便携 ZIP](https://github.com/lkun45598-lgtm/TokenVane/releases/download/v8.0.0/TokenVane-8.0.0-Windows-x64.zip) |
| macOS Apple Silicon | [DMG](https://github.com/lkun45598-lgtm/TokenVane/releases/download/v8.0.0/TokenVane-8.0.0-macOS-arm64.dmg) · [ZIP](https://github.com/lkun45598-lgtm/TokenVane/releases/download/v8.0.0/TokenVane-8.0.0-macOS-arm64.zip) |
| macOS Intel | [DMG](https://github.com/lkun45598-lgtm/TokenVane/releases/download/v8.0.0/TokenVane-8.0.0-macOS-x64.dmg) · [ZIP](https://github.com/lkun45598-lgtm/TokenVane/releases/download/v8.0.0/TokenVane-8.0.0-macOS-x64.zip) |

Windows 完整解压后运行 `TokenVane.exe`，保留同目录 DLL，需要 WebView2 Runtime。Mac 将应用拖入“应用程序”；当前 Mac 包为 ad-hoc 签名，尚未经过 Apple 公证。系统首次拦截时可在确认来源后通过 Finder 的“打开”操作或系统隐私与安全设置处理。

[版本说明与 SHA-256 校验值](https://github.com/lkun45598-lgtm/TokenVane/releases/tag/v8.0.0) · [反馈问题](https://github.com/lkun45598-lgtm/TokenVane/issues)

## 从哪里开始

- **首页**：今天、本周、本月的 Token 和估算费用，最近七天趋势，以及按账号分组的完整额度。
- **用量分析**：趋势与项目、模型、会话明细；每日活动热力图、单日峰值、累计量和连续天数。设备、客户端、项目和模型筛选按需展开。
- **账号与额度**：选择服务查看账号。ChatGPT / Codex 账号旁的“切换 Codex”更新本机登录；“Codex 当前账号”和“代理默认”分别显示。切换后重新启动已打开的 Codex 客户端。
- **数据来源**：发现本机日志、配置 SSH 服务器和自定义/API 日志，维护模型单价。
- **客户端管理**：供应商、代理、MCP、Skills、提示词、插件、会话和请求诊断；只在需要配置客户端时进入。

没有日志时，首页会提示接入数据；查看用量无需先配置供应商或代理。界面支持浅色、深色、跟随系统、密度与缩放设置。

## 数据与升级

新版本使用 `~/.tokenvane` 保存应用配置。首次启动合并旧版留存的统计元数据和 Codex 账号，保留已有新版凭据，并保留旧文件；账号按 workspace 与用户身份去重，不将不同 workspace 合并。旧账号如有失效凭据，仍需重新登录。新应用的服务器自动同步默认关闭，检查连接后再开启。

Codex 一键切换直接支持本机文件式 ChatGPT 登录。钥匙串、临时凭据、WSL 或管理策略限制会给出原因，不静默改变其认证方式。未收录的当前 ChatGPT 登录会先保存，再切走；程序不会自动关闭 Codex。

Token 来自实际可读日志；费用按模型单价估算，不是订阅账单或余额。未知价格单列未计价。缺失、不可读或没有 usage 的请求无法还原。跨设备统计和“请求与性能”的采集范围不同，总量不能相加。

## 开发与许可

[构建与验收](TOKENVANE_BUILD.md) · [页面与统计口径](WORKBENCH_NAVIGATION.md)

基于 [CC Switch](https://github.com/farion1231/cc-switch) 4.0.46（`5637b12`），遵循 MIT；上游说明保留于 [README_CC_SWITCH.md](README_CC_SWITCH.md)。完整署名见 [LICENSE](LICENSE) 与 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。TokenVane 使用独立发布渠道，不安装 CC Switch 上游更新包。

Gemini 额度刷新沿用已安装 Gemini CLI 的 OAuth 客户端配置，也可通过 `GEMINI_OAUTH_CLIENT_ID` 与 `GEMINI_OAUTH_CLIENT_SECRET` 成对提供。TokenVane 不内置第三方 OAuth 客户端凭据；无法找到配置时，请先运行 Gemini CLI 更新登录凭据。
