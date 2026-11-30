<div align="center">
  <img src="src/assets/tokenvane.svg" width="72" height="72" alt="TokenVane logo" />
  <h1>TokenVane</h1>
  <p><strong>AI usage, in perspective.</strong></p>
  <p>面向开发者的本机与服务器 AI 用量分析工具</p>
  <p>
    <a href="https://github.com/lkun45598-lgtm/TokenVane/actions/workflows/tokenvane-macos.yml"><img alt="macOS build" src="https://github.com/lkun45598-lgtm/TokenVane/actions/workflows/tokenvane-macos.yml/badge.svg" /></a>
    <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-64748b" /></a>
    <img alt="Tauri 2" src="https://img.shields.io/badge/Tauri-2-64748b" />
  </p>
  <p><a href="#开始使用">开始使用</a> · <a href="#支持范围">支持范围</a> · <a href="docs/macos.md">macOS 构建</a> · <a href="#开发">开发</a></p>
</div>

TokenVane 将 Codex、Claude Code、Antigravity、DeepSeek Harness 和已接入的 API 用量汇集到一个桌面应用。用同一套时间、设备、客户端、项目和模型筛选，查看 Token、缓存效率与参考成本；在独立入口管理账号额度和余额。

应用以本机数据为中心，无需建立 TokenVane 云端账号。新安装读取使用者自己的日志，不预置开发者的账号、服务器或历史数据。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/usage-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="docs/images/usage-light.png" />
  <img src="docs/images/usage-dark.png" alt="TokenVane 用量统计：Token 指标、缓存命中率、趋势与客户端构成" />
</picture>

<p align="center"><sub>真实桌面应用截图，使用隔离的合成示例数据。</sub></p>

## 核心能力

- **统一用量分析**：总 Token、输入、输出、缓存读取、缓存写入、加权缓存命中率和 USD 估算成本。
- **一致的时间范围**：按日、周、月、年、最近 24 小时或全部历史查看；图表和表格共用筛选条件。
- **多来源汇总**：自动发现支持的本机日志，自定义目录，并通过 SSH 增量采集自己的服务器。
- **账号与额度**：集中查看各平台返回的订阅用量窗口、重置时间或账户余额，保留查询状态。
- **可解释的估价**：四项 Token 分别定价；未知模型保持未计价，可按来源和模型设置单价。
- **桌面体验**：浅色与深色主题、托盘运行，统计程序打开后按设置自动同步，退出后停止采集。

## 支持范围

| 数据来源 | 历史用量 | 账号与额度 |
| --- | --- | --- |
| Codex | 本机及服务器 JSONL 日志 | 已登录账号的用量窗口与重置时间 |
| Claude Code | 本机及服务器日志，含子代理与流式记录去重 | Claude 订阅登录的可用额度窗口 |
| Antigravity | 本机保留的会话记录 | 本机客户端已运行并登录时查询 |
| DeepSeek Harness | 本机日志与可读取的远端记录 | 官方平台登录账号的余额 |
| DeepSeek API | 含 usage 的已接入 API 日志 | 官方 API Key 对应的账户余额 |
| 其他 API / 模型 | 支持格式中实际返回的 usage | 暂无通用余额接口 |

客户端与模型是不同维度。Claude Code 使用第三方模型时，模型名保留日志原值。日志不足以可靠判定计费账号时，不将历史用量强行归给当前登录账号。

额度查询依赖各平台登录状态和接口可用性。Claude 订阅额度使用兼容查询接口，目前没有稳定的第三方 API 契约；API Key 或第三方登录不能代替 Claude 订阅登录。详见 [Claude Code 接入说明](docs/claude-code.md)。

## 开始使用

### 安装

| 平台 | 分发形式 | 当前状态 |
| --- | --- | --- |
| Windows x64 | 便携 ZIP，解压后运行 `TokenVane.exe` | 已完成本机原生桌面验证；需要 WebView2 Runtime |
| macOS · Apple Silicon | 原生 arm64 DMG / ZIP | macOS 15 原生构建、回归及安装包检查通过 |
| macOS · Intel | 原生 x64 DMG / ZIP | macOS 15 原生构建、回归及安装包检查通过 |

已发布版本以本仓库的 [Releases](https://github.com/lkun45598-lgtm/TokenVane/releases) 为准。macOS 构建产物可在 [Actions](https://github.com/lkun45598-lgtm/TokenVane/actions/workflows/tokenvane-macos.yml) 对应运行的 Artifacts 中下载，需要登录 GitHub。默认 CI 包使用 ad-hoc 签名；正式分发的 Developer ID 签名和 Apple 公证需要配置发行证书，详见 [macOS 文档](docs/macos.md)。

[当前 macOS 验收记录与安装包](https://github.com/lkun45598-lgtm/TokenVane/actions/runs/46363172818)。自动验收环境为 macOS 15；更早系统、真实供应商账号查询和首次 SSH 接入尚未实机验收。

### 接入自己的数据

1. 打开“数据源”，自动发现本机客户端；日志放在其他位置时填写自定义目录。
2. 需要服务器数据时，添加自己的 SSH 连接和日志范围，先核验服务器主机指纹，再配置本机 SSH 密钥代理。
3. 开启服务器自动同步。程序运行期间启动即采集，之后每 5 分钟增量更新；最小化到托盘仍会运行。
4. 进入“用量统计”分析数据，在“账号与额度”使用自己的登录或 API Key 查询。

本机统计不需要服务器。远端采集需要可用 SSH 连接与服务器上的 Python 3.8+，权限范围以登录用户可读取的日志为准。连接失败保留上次成功快照。

直接 API 请求只有被调用程序或采集代理记录 usage 后才能统计；查询余额不会取得历史请求。附带代理的接入方法见 [使用指南](docs/getting-started.md#api-用量和-api-余额)。

## 统计口径

```text
输入 Token = 未缓存输入 + 缓存读取 + 缓存写入
总 Token   = 输入 Token + 输出 Token
缓存命中率 = 缓存读取 / 输入 Token
```

缓存命中率按 Token 加权，输入为零时显示 `—`。OpenAI 风格日志中的缓存通常已包含在输入计数内，不会再次相加；思考 Token 作为输出子集处理。

同一响应的流式片段和可识别的副本参与去重。没有响应标识的记录存在去重边界；没有准确时间的历史汇总不会被伪造成小时明细。已删除、无权限或没有记录 usage 的请求无法还原。

估算成本是按参考单价计算的 USD 金额，**不等于实际账单、订阅费用或账户余额**。内置价格有核验日期，不自动追溯历史价格；未知价格单列为未计价。单价覆盖率表示定价覆盖程度，不代表日志采集完整率。不同平台、币种的余额不合并。

## 数据与凭据

统计、连接配置与缓存保存在当前用户的设备上。SSH 采集只返回统计元数据、项目路径、标识与计数，不传输会话正文、登录文件或私钥。API 采集代理只保存计量字段，不保存认证头、提示词或回答。

- **Windows**：选择记住的 DeepSeek API Key 使用当前用户绑定的 DPAPI 加密；SSH 私钥由系统 OpenSSH Agent 管理。
- **macOS**：DeepSeek API Key 和 SSH 私钥口令使用系统钥匙串；Claude 登录从对应配置目录的钥匙串项或其凭据文件读取。
- **账号查询**：向对应供应商发起请求，依赖使用者自己的登录或密钥。TokenVane 不修改 Claude 登录，也不自动刷新其令牌。

程序保留 `com.ccusage.codex.desktop` 作为兼容存储标识，升级可继续使用已有配置：

| 平台 | 应用数据目录 |
| --- | --- |
| Windows | `%APPDATA%\com.ccusage.codex.desktop` |
| macOS | `~/Library/Application Support/com.ccusage.codex.desktop` |

发行包不包含本机缓存和密钥；分享整个配置目录则可能包含账号数据，不应作为分发方式。升级前退出旧实例。当前版本通过 TokenVane 完整安装包更新，上游原版的自动更新已禁用。

## 开发

技术栈：Tauri 2、Rust、React 19、TypeScript、Vite、Tailwind CSS、Recharts。

源码目录：`src/` 为界面与统计逻辑，`src-tauri/` 为原生后端，`e2e/` 为桌面测试，`scripts/` 为采集和打包工具，`docs/` 为使用与开发说明。测试、锁文件和平台配置是可复现构建的一部分。

需要 Node.js 24 LTS（24.15+）或 26+、pnpm 10、Rust 稳定版，以及对应平台的 [Tauri 构建依赖](https://v2.tauri.app/start/prerequisites/)。macOS 原生打包需要 Xcode 命令行工具；Windows 原生开发需要 C++ 工具链与 WebView2。

仓库默认使用 `sccache` 编译缓存。未安装时，先在当前终端将 `RUSTC_WRAPPER` 设为空，再执行开发或构建命令；CI 已配置此项。

```bash
git clone https://github.com/lkun45598-lgtm/TokenVane.git
cd TokenVane
pnpm install --frozen-lockfile
pnpm dev:app
```

常用检查：

```bash
pnpm typecheck
pnpm exec vitest run src/lib/unified-usage.test.ts src/lib/usage-workspace.test.ts src/lib/workspace-time.test.ts
pnpm test:e2e:build
pnpm exec wdio run ./wdio.universal.conf.ts
pnpm exec wdio run ./wdio.claude.conf.ts
pnpm exec wdio run ./wdio.platform.conf.ts
```

原生桌面回归通过 WDIO 启动真实 Tauri 应用，并使用隔离的合成数据。macOS 工作流还验证钥匙串读写与账号隔离、安装包架构、签名完整性及 DMG。构建通过不代表所有供应商的真实付费账号均已验收。

完整命令与平台要求见 [开发说明](docs/development.md)。

## 参与项目

问题与建议请提交到 [Issues](https://github.com/lkun45598-lgtm/TokenVane/issues)。报告统计偏差时，附上客户端版本、日志格式、预期口径和脱敏样例；不要提交登录文件、API Key、私钥或完整私人会话。

## 许可

[MIT License](LICENSE)
