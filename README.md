# TokenVane

在 Windows 和 macOS 上汇总本机与 SSH 服务器的 AI 用量，按模型、项目和日期查看 Token 与估算费用。

[下载最新版](https://github.com/lkun45598-lgtm/TokenVane/releases/latest) · [更新记录](CHANGELOG.md) · [开发指南](docs/development.md) · [反馈问题](https://github.com/lkun45598-lgtm/TokenVane/issues)

![TokenVane 首页，显示近期趋势、模型分布和账号额度](docs/tokenvane/home.png)

## 下载安装

| 系统 | 选择文件 | 安装方式 |
| --- | --- | --- |
| Windows x64 | Windows-x64.zip | 完整解压，保留同目录 DLL，运行 `TokenVane.exe`。需要 WebView2 Runtime |
| macOS M 系列 | macOS-arm64.dmg 或 .zip | 将应用拖到“应用程序” |
| macOS Intel | macOS-x64.dmg 或 .zip | 将应用拖到“应用程序” |

发布页提供 SHA-256 校验值。macOS 包使用 ad-hoc 签名，未经 Apple 公证。

**从 8.0.1 或更早版本升级**　先退出旧版，手动安装一次，保留 `~/.tokenvane` 中的账号、配置和用量数据。

**从 8.1.0 起**　应用会提醒新版本，也可以在“设置 → 关于”手动检查或关闭提醒。点击“下载并校验”，确认“安装并重启”后才替换程序并保留旧版备份。目录只读时请手动安装。

## 开始使用

1. **数据来源**　检查本机日志目录，按需添加 API 日志或 SSH 服务器。服务器自动同步默认关闭。
2. **用量分析 → [模型用量](docs/tokenvane/models.png)**　搜索模型或来源，展开查看用量和估算费用。首页的“全部历史模型”会清除时段与项目筛选。
3. **数据来源 → 模型单价**　可联网更新参考价格，或为某个来源和模型填写固定单价。保存后按新价格重估历史记录，自定义价格优先。

[每日活动](docs/tokenvane/daily-activity.png) 可按天回看用量。[账号与额度](docs/tokenvane/codex-accounts.png) 可查询订阅额度。[客户端管理](docs/tokenvane/client-management.png) 提供供应商、代理、MCP 和 Skills 等可选配置。

## 常见问题

**找不到模型？** 先点“全部历史模型”，再检查日志是否可读、是否包含用量记录。可管理的客户端不一定支持用量采集。没有保存的记录无法还原。

**有 Token 却没有费用？** 缺少单价的用量仍计入总数，标为“未计价”。估算只覆盖已知单价，实际费用以服务商账单为准。请勿与“请求与性能”中的代理用量相加。

**切换 Codex 后仍是原账号？** 重启已打开的客户端，检查“Codex 当前账号”。“代理默认”仅影响代理请求。

[贡献说明](docs/contributing.md) · 基于 [CC Switch](https://github.com/farion1231/cc-switch) 构建 · [MIT 许可](LICENSE) · [第三方署名](THIRD_PARTY_NOTICES.md)
