# TokenVane 8

**看懂 AI 用量、估算费用和账号额度，在需要时管理客户端。**

TokenVane 是面向 AI 编程工具的中文桌面工作台。它把本机日志、SSH 服务器快照和已接入的 API 用量放在一起，提供每日活动热力图、项目与模型分析、账号额度，以及 Codex 登录账号一键切换。

8.0 基于 CC Switch 重建客户端管理底座，加入供应商切换、本地代理、MCP、Skills 等功能。默认首页仍围绕用量、费用和额度，查看统计无需先配置代理或供应商。

[下载 8.0.1](https://github.com/lkun45598-lgtm/TokenVane/releases/tag/v8.0.1) · [快速开始](#快速开始) · [账号切换](#codex-登录账号一键切换) · [反馈问题](https://github.com/lkun45598-lgtm/TokenVane/issues) · [构建说明](docs/development.md)

![每日活动：年度用量热力图与统计摘要](docs/tokenvane/daily-activity.png)

*截图来自新版原生应用，使用演示用量和合成账号；图中的费用、账号与单价不代表真实账单或订阅权益。*

## 下载与安装

| 平台 | 下载 | 打开方式 |
| --- | --- | --- |
| Windows x64 | [便携 ZIP](https://github.com/lkun45598-lgtm/TokenVane/releases/download/v8.0.1/TokenVane-8.0.1-Windows-x64.zip) | 完整解压，运行 `TokenVane.exe` |
| macOS Apple Silicon | [DMG](https://github.com/lkun45598-lgtm/TokenVane/releases/download/v8.0.1/TokenVane-8.0.1-macOS-arm64.dmg) · [ZIP](https://github.com/lkun45598-lgtm/TokenVane/releases/download/v8.0.1/TokenVane-8.0.1-macOS-arm64.zip) | 适用于 M 系列芯片，将应用拖入“应用程序” |
| macOS Intel | [DMG](https://github.com/lkun45598-lgtm/TokenVane/releases/download/v8.0.1/TokenVane-8.0.1-macOS-x64.dmg) · [ZIP](https://github.com/lkun45598-lgtm/TokenVane/releases/download/v8.0.1/TokenVane-8.0.1-macOS-x64.zip) | 适用于 Intel 芯片，将应用拖入“应用程序” |

- Windows 需要 WebView2 Runtime；请保留 ZIP 中与 EXE 同目录的 DLL，不要只复制 EXE。
- Mac 包使用 ad-hoc 签名，**尚未经过 Apple 公证**。确认下载来源后，可通过 Finder 的“打开”或系统“隐私与安全”设置允许启动。
- 本次提供 Windows x64、Mac arm64 与 Mac x64；没有发布 Linux 或 Windows ARM 安装包。
- 校验文件：[SHA256SUMS.txt](https://github.com/lkun45598-lgtm/TokenVane/releases/download/v8.0.1/SHA256SUMS.txt)。Mac ZIP 另附说明与 API 日志辅助脚本。

## 快速开始

1. **先看首页。** 查看今天、本周或本月的 Token、估算费用、最近七天趋势和账号额度。没有数据时，按页面提示打开“数据来源”。
2. **确认日志来源。** 检查本机日志目录；需要统计服务器时，再添加 SSH 连接或接入已有日志。只有实际读取到的记录才会进入统计。
3. **需要时连接账号。** 在“账号与额度”选择服务，登录或导入账号，再查询服务返回的额度。用量日志与订阅额度分别采集。
4. **最后按需配置客户端。** 只有在切换 API 供应商、启用本地代理或管理 MCP / Skills 时，才需要进入“客户端管理”。

外观设置位于“设置 → 通用”，支持浅色、深色、跟随系统、界面密度与缩放。

## 8.0.1 计价修复

- 补齐 GPT-6.3 Astra、Opus 5、Claude 官方日期型号及 DeepSeek Flash 的参考价格，修正 GPT-5.6 Sol 单价。
- 在 **“数据来源 → 模型单价 → 更新参考价格”** 独立刷新参考价，立即重新估算历史记录；自定义单价保持优先，更新失败保留原价格。
- 在线价格来自 models.dev 的 OpenAI、Anthropic、Google 原厂文本模型条目。未知代理别名、自部署模型及缓存写入期限缺失的部分继续单列未计价。
- 金额按当前参考价估算，不是历史账单。DeepSeek 使用峰时参考价，非峰时价格低 50%。

## 8.0 的主要变化

| 能力 | 可以做什么 |
| --- | --- |
| 用量与额度首页 | 汇总 Token、估算费用和趋势；按账号显示额度档位、重置时间、剩余重置次数与刷新状态 |
| 每日活动 | 一天一个格子查看全年活动，比较累计 Token、单日峰值、活跃天数和连续天数 |
| 用量分析 | 查看趋势及项目、模型等明细，按设备、客户端、项目和模型筛选，点击热力图日期进入当天详情 |
| Codex 账号切换 | 合并旧版保存的账号，显示当前本机登录，一键切换已保存的 ChatGPT / Codex 账号 |
| 客户端管理 | 管理供应商、直连与路由、本地代理、MCP、Skills、提示词、插件和会话 |
| 界面整理 | 五个主要入口、按需展开的筛选、统一配色、18 个客户端品牌 Logo 和键盘操作 |

### 五个入口，各管一件事

| 入口 | 适合什么时候用 |
| --- | --- |
| **首页** | 快速了解当前用量、费用和账号额度 |
| **用量分析** | 对比日期、项目和模型，查看每日活动与明细 |
| **账号与额度** | 登录、导入、切换账号，查询额度 |
| **数据来源** | 检查日志目录、SSH 连接、自定义日志和模型单价 |
| **客户端管理** | 配置客户端的供应商、代理及扩展，诊断请求 |


## Codex 登录账号一键切换

进入 **“账号与额度 → ChatGPT / Codex”**，点击已保存账号旁的 **“切换 Codex”**。

![Codex 账号：分别显示当前登录与代理默认](docs/tokenvane/codex-accounts.png)

- **Codex 当前账号**：当前本机登录凭据对应的账号。
- **代理默认**：代理未指定账号时使用的默认账号；切换本机登录不会同时更改它。
- 切换前会保留尚未收录的当前文件式 ChatGPT 登录；切换后需要**重新启动已打开的 Codex 客户端**。TokenVane 不会自动关闭正在工作的 Codex。
- 首次启动会合并旧版保存的账号，按 workspace 与用户身份去重，保留已有新版凭据和旧文件。已删除的账号不会在每次启动时反复导入。
- 当前直接支持**本机文件式 ChatGPT 登录**。钥匙串、临时凭据、WSL 或管理策略限制会显示原因，不会静默转换认证方式。

这里切换的是 Codex 登录账号。API 供应商配置位于“客户端管理 → Codex”，两者用途不同。

## 每日活动与统计口径

热力图支持切换年份、Token / 估算费用，以及设备、客户端、项目和模型范围。悬浮查看每天的记录，点击日期进入明细。

| 指标 | 含义 |
| --- | --- |
| Token | 日志中记录的输入、缓存读取、缓存写入与输出，按来源规则处理重叠与去重 |
| 估算费用 | 根据已配置的模型单价计算；未知价格单列未计价 |
| 账号额度 | 账号服务返回的订阅使用状态，与日志 Token 分开显示 |
| 连续天数 | 按所选时区的自然日计算；当前连续天数可截至今天或昨天，并可跨年 |

**费用估算不是实际账单，Token 总量也不能直接换算订阅剩余额度。** 空白格表示没有采集到记录，不保证当天没有使用；缺失、不可读或不含 usage 的请求无法还原。历史记录缺少小时信息时，不会虚构小时分布。

“客户端管理 → 请求与性能”用于代理及会话诊断，其采集范围与跨设备用量统计不同，两个页面的总量不能相加。

## 数据从哪里来

| 来源 | 接入方式与范围 |
| --- | --- |
| 本机日志 | 发现和读取 Codex、Claude Code、DeepSeek Harness、Antigravity 等已有日志，按实际可读目录和记录格式统计 |
| SSH 服务器 | 配置连接与扫描范围，采集远端可读日志并保留快照；需要可用的 SSH 认证 |
| 自定义 / API 日志 | 添加日志目录，或使用随包提供的采集辅助脚本；只计算实际接入的 usage 记录 |
| 账号服务 | 在“账号与额度”连接相应服务，查询订阅额度或余额；可用字段依服务而异 |

**管理列表中的 18 个客户端，不代表 18 种客户端都已接入跨设备用量采集。** 是否能统计，取决于日志是否可读、格式是否受支持，以及请求是否包含有效 usage。

## 客户端管理

![客户端管理：品牌 Logo、MCP、Skills 与诊断入口](docs/tokenvane/client-management.png)

客户端管理沿用 CC Switch 的能力，按客户端支持情况提供：

- 供应商配置与切换，直连、路由及聚合设置。
- 本地 API 代理与请求诊断。
- MCP 服务统一配置，并按客户端启用。
- Skills 导入、安装和启用管理。
- 提示词、插件、会话检索及客户端安装与更新入口。

界面提供 Claude Code、Claude Desktop、Codex、Gemini CLI、Grok Build、OpenCode、OpenClaw、Hermes、Pi、MiniMax Code、Kimi Code、DeepSeek Harness、Antigravity、Oh My Pi、Copilot CLI、WorkBuddy、CodeBuddy 和 ZCode 入口。不同客户端的配置格式与支持项不同，具体以对应页面为准。

启用代理或切换供应商会修改目标客户端配置；已有会话可能需要重新启动才能采用新设置。TokenVane 使用独立发布渠道，不安装 CC Switch 上游的应用更新包。

## 从旧版本升级

- 新版应用配置保存在用户目录 **`~/.tokenvane`**，用量元数据位于其 `usage` 子目录。
- 首次启动会复制旧 TokenVane 留存的统计快照、连接和价格等元数据，只补充目标中缺少的文件，保留旧文件和已有新版数据。
- 旧 Codex 账号按前述规则合并；凭据已失效的账号仍需重新登录。
- 新版的服务器自动同步**默认关闭**，请先检查连接与扫描范围，再自行开启。
- 删除旧程序目录或压缩包，与删除用户目录中的账号、配置及统计数据是不同操作。不要把 `~/.tokenvane` 当作可随意删除的程序缓存。

## 常见问题

**第一次打开没有数据？**

打开“数据来源”检查客户端日志目录和读取状态。接入 API、另一台设备或服务器后，才会有对应来源的数据；软件无法补回从未保存的 usage。

**切换 Codex 后，已打开的客户端还是旧账号？**

先退出并重新启动该 Codex 客户端，再检查“Codex 当前账号”。若客户端使用钥匙串、WSL 或其他受限凭据后端，按页面提示处理。

**为什么有 Token 却没有费用，或者费用与账单不同？**

检查“数据来源”中的模型单价。没有价格的部分单列未计价；服务账单、订阅权益、折扣和这里的单价估算并非同一口径。

**Gemini 额度过期怎么办？**

刷新会读取已安装 Gemini CLI 的 OAuth 客户端配置，也可通过 `GEMINI_OAUTH_CLIENT_ID` 与 `GEMINI_OAUTH_CLIENT_SECRET` 成对提供。找不到配置时，先运行 Gemini CLI 更新登录凭据。TokenVane 不内置第三方 OAuth 客户端凭据。

**反馈时需要提供什么？**

在 [Issues](https://github.com/lkun45598-lgtm/TokenVane/issues) 说明版本、操作系统、复现步骤、预期和实际结果。截图与日志中请隐藏邮箱、服务器地址、API Key 和登录令牌。

## 构建与验证

使用 Node.js 22、pnpm 10.12.3、Rust 1.95，以及 Tauri 对应平台的原生构建依赖：

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm run build:renderer
pnpm tauri build --no-bundle
```

完整依赖、原生回归和 macOS 打包方法见 [开发指南](docs/development.md)；提交改动前请阅读 [贡献说明](docs/contributing.md)。

8.0 发布验证覆盖完整应用及 E2E 类型检查、120 项相关前端测试、Windows 正式 EXE 的账号与界面回归，以及 Mac 两种架构各自的原生测试、5 项 UI 回归、签名、DMG 和最终 `.app` 启动检查。验证使用合成账号与本地模拟服务，不代表已逐一验证所有真实供应商的在线授权。

## 许可与致谢

TokenVane 基于 [CC Switch](https://github.com/farion1231/cc-switch) 构建，遵循 [MIT 许可证](LICENSE)；第三方版权与署名见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

各客户端品牌名称与 Logo 用于识别对应工具，归各自权利人所有。
