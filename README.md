<div align="center">
  <img src="src/assets/tokenvane.svg" width="72" height="72" alt="TokenVane" />
  <h1>TokenVane</h1>
  <p>跨客户端、跨设备的 AI 用量分析</p>
  <p>
    <a href="https://github.com/lkun45598-lgtm/TokenVane/releases/tag/v7.3.0-rc.1"><img alt="Preview" src="https://img.shields.io/badge/release-7.3.0--rc.1-64748b" /></a>
    <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-64748b" /></a>
  </p>
  <p><a href="#下载">下载</a> · <a href="#使用">使用</a> · <a href="docs/getting-started.md">使用指南</a> · <a href="docs/development.md">开发文档</a></p>
</div>

TokenVane 将本机客户端、SSH 服务器与 API 日志中的 AI 用量汇集到一个桌面应用。按时间、设备、客户端、项目和模型筛选，查看输入输出 Token、缓存效率与估算成本，并在独立页面查询账号额度和余额。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/usage-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="docs/images/usage-light.png" />
  <img src="docs/images/usage-dark.png" alt="TokenVane 用量统计" />
</picture>

<p align="center"><sub>界面预览 · 示例数据</sub></p>

## 下载

| 平台 | 安装包 |
| --- | --- |
| Windows x64 | [便携 ZIP](https://github.com/lkun45598-lgtm/TokenVane/releases/download/v7.3.0-rc.1/TokenVane-7.3.0-Windows-x64.zip) |
| macOS · Apple Silicon | [DMG](https://github.com/lkun45598-lgtm/TokenVane/releases/download/v7.3.0-rc.1/TokenVane-7.3.0-macOS-arm64.dmg) · [ZIP](https://github.com/lkun45598-lgtm/TokenVane/releases/download/v7.3.0-rc.1/TokenVane-7.3.0-macOS-arm64.zip) |
| macOS · Intel | [DMG](https://github.com/lkun45598-lgtm/TokenVane/releases/download/v7.3.0-rc.1/TokenVane-7.3.0-macOS-x64.dmg) · [ZIP](https://github.com/lkun45598-lgtm/TokenVane/releases/download/v7.3.0-rc.1/TokenVane-7.3.0-macOS-x64.zip) |

当前为预发布版。Windows 解压后运行 `TokenVane.exe`，需要 WebView2 Runtime；Mac 将应用拖入“应用程序”，当前安装包尚未经过 Apple 公证。版本说明与校验值见 [Release](https://github.com/lkun45598-lgtm/TokenVane/releases/tag/v7.3.0-rc.1)。

## 功能

- **用量分析**：输入、输出、缓存读取、缓存写入、加权缓存命中率和参考成本。
- **时间与筛选**：日、周、月、年、近 24 小时与全部历史，组合筛选设备、客户端、项目和模型。
- **多设备采集**：自动发现本机日志，通过 SSH 增量同步服务器；应用运行期间每 5 分钟更新。
- **账号与额度**：查看订阅用量窗口、重置时间，以及 DeepSeek Harness 和 API 余额。
- **价格管理**：模型参考价与按来源设置的自定义单价，未知模型单列为未计价。
- **桌面体验**：浅色与深色主题、托盘运行、本机数据存储。

## 支持的客户端

| 来源 | 用量统计 | 账号与额度 |
| --- | --- | --- |
| Codex | 本机与服务器日志 | 登录账号的用量窗口与重置时间 |
| Claude Code | 本机、服务器及子代理日志 | Claude 订阅额度 |
| Antigravity | 本机保留的会话记录 | 运行中客户端的模型额度 |
| DeepSeek Harness | 已接入的客户端日志 | 官方平台账号余额 |
| DeepSeek API | 接入采集的 API 日志 | 官方 API 账户余额 |
| 其他模型 / API | 支持格式中的 usage 记录 | 依服务接口提供 |

## 使用

1. 在“数据源”发现本机客户端，或指定自定义日志目录。
2. 添加自己的 SSH 服务器，完成主机指纹核验和密钥代理配置。
3. 在“用量统计”选择时间与筛选条件；在“账号与额度”查询对应平台。

远端采集需要服务器安装 Python 3.8+。直接 API 请求的采集方式见 [使用指南](docs/getting-started.md#api-用量和-api-余额)。

缓存命中率按 Token 加权计算；成本按模型单价估算，与实际账单分开。日志覆盖、去重和定价规则见 [统计说明](docs/usage-estimate.md)，账号接入与凭据保存见 [使用指南](docs/getting-started.md) 和 [macOS 说明](docs/macos.md)。

## 开发

技术栈：Tauri 2、Rust、React、TypeScript、Vite。

```bash
git clone https://github.com/lkun45598-lgtm/TokenVane.git
cd TokenVane
pnpm install --frozen-lockfile
pnpm dev:app
```

环境依赖、构建和测试命令见 [开发文档](docs/development.md)。

## 反馈与许可

通过 [Issues](https://github.com/lkun45598-lgtm/TokenVane/issues) 提交问题与建议，日志样例请先脱敏。

[MIT License](LICENSE)
