# TokenVane

**按项目、模型和日期查看 Token 用量与估算费用。**

TokenVane 支持 Windows 和 macOS。它读取 Codex、Claude Code、DeepSeek Harness 和 Antigravity 的本机日志，也能通过 SSH 汇总多台服务器的用量。

[下载最新版](https://github.com/lkun45598-lgtm/TokenVane/releases/latest) · [更新记录](CHANGELOG.md) · [反馈问题](https://github.com/lkun45598-lgtm/TokenVane/issues)

![首页展示今日用量、近 7 天趋势、模型占比和账号额度](docs/tokenvane/home.png)

演示截图 · [首页](docs/tokenvane/home.png) · [模型明细](docs/tokenvane/models.png) · [每日活动](docs/tokenvane/daily-activity.png) · [账号与额度](docs/tokenvane/codex-accounts.png) · [客户端管理](docs/tokenvane/client-management.png)

## 下载安装

在发布页的 **Assets** 中选包，校验值见 `SHA256SUMS.txt`。

| 设备 | 文件名后缀 |
| --- | --- |
| Windows x64 | `Windows-x64.zip` |
| Mac（Apple 芯片） | `macOS-arm64.dmg` |
| Mac（Intel） | `macOS-x64.dmg` |

**Windows**　完整解压，保留 DLL，运行 `TokenVane.exe`。需要 WebView2 Runtime。

**macOS**　打开 DMG，将应用拖入“应用程序”。另提供 ZIP。Mac 版使用 ad-hoc 签名，未经 Apple 公证。

## 第一次使用

1. **看本机用量**　自动读取本机日志，无需代理。首页为空时，点「数据来源 → 自动发现本机客户端」，或填写日志目录后重新扫描。
2. **找历史模型**　首页最多列出 5 个模型。点「全部历史模型」清除日期和项目筛选，再搜模型名或来源。仅见于旧汇总的模型单列，不计入总量。
3. **查项目用量**　在「用量分析」选择日期和项目，切到「模型用量」。展开模型可按来源对比输入、输出、缓存读写和费用。

<details>
<summary>接入 SSH 服务器或 API 日志</summary>

- **SSH**　在「数据来源 → 连接设置」添加并保存服务器，点「同步全部服务器」。本机需要 SSH，远端需要 Python 3.8+。首次连接需确认主机指纹，自动同步默认关闭。
- **API**　让请求经过 ZIP 包内的 [api-tools/api_usage_proxy.py](scripts/api_usage_proxy.py)，再把输出目录填入「数据来源 → 自定义日志目录与 API 采集」。未记录的历史请求无法补录。

</details>

## 费用和额度

**有用量却没有费用？** 缺少单价的 Token 仍计入总量，费用只按已知单价估算。

在「模型用量」筛选「含未计价用量」，展开模型，点「设置单价」。自定义单价优先，保存后会重新估算历史费用。可在「数据来源 → 模型单价」更新参考价。

订阅额度见「账号与额度」，实际扣费以服务商账单为准。请勿重复加上「请求与性能」中的代理用量。

**Antigravity 额度**　打开 Antigravity 桌面端，确认登录的账号与 TokenVane 当前账号一致。首页可同时查看 Codex 和 Antigravity。Gemini 与 Claude/GPT 的 5 小时、每周剩余额度和重置时间以服务返回的数据为准。

<details>
<summary>切换 Codex 后仍显示原账号</summary>

请重启客户端，检查「Codex 当前账号」。「代理默认」只影响代理请求。供应商、代理、MCP 和 Skills 可在「客户端管理」中配置。

</details>

## 升级与备份

升级前请备份用户目录下的 `.tokenvane`，其中保存了账号、配置和用量。用过独立配置库的用户也请备份 `.tokenvane-studio`。在「客户端管理 → 独立配置库」中可以继续使用独立版的配置和备份。两个库都能写入客户端配置，切换前请核对目标并退出旧版。

- **8.0.1 及更早版本**　退出旧版，保留 `.tokenvane`，手动安装一次。
- **8.1.0 起**　收到提醒后点「下载并校验」，确认「安装并重启」后才替换程序并备份旧版。「设置 → 关于」可手动检查或关闭提醒。安装目录只读时需手动安装。

[开发指南](docs/development.md) · [贡献说明](docs/contributing.md) · 基于 [CC Switch](https://github.com/farion1231/cc-switch) 构建 · [MIT 许可](LICENSE) · [第三方署名](THIRD_PARTY_NOTICES.md)
