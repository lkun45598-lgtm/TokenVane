# 更新记录

## 8.1.1

- 首页优先显示各服务的当前账号，方便同时查看 Codex 和 Antigravity 额度。
- 修复 Antigravity 的 5 小时额度缺失问题。按 Gemini 和 Claude/GPT 分组显示服务返回的 5 小时、每周剩余额度及重置时间。
- 核对 Antigravity 桌面端的登录账号，避免切换时串用额度。刷新失败时标明缓存状态。

## 8.1.0

- Windows 与 macOS 可在应用内检查正式版、下载并核对 SHA-256，确认后安装、备份旧版并重启。旧版用户需要先手动升级一次。
- 首页增加模型分布，用量分析支持搜索全部历史模型、按来源展开和筛选未计价用量。
- 扩充内置及可在线更新的参考价格目录。可按来源套用或填写单价，保存前可核对。
- 重排主要页面，浅色主题和托盘改用纯白底，改善窄窗口和深色模式显示。
- 减少大批历史记录的重复日期计算，移除服务器页已经停用的统计逻辑。

## 8.0.1 · 2026-12-15

- 补齐 GPT-6.3 Astra、Opus 5、Claude 官方日期型号及 DeepSeek Flash 的参考价格，修正 GPT-5.6 Sol 单价。
- 用量统计价格设置加入独立在线更新，读取 models.dev 的 OpenAI、Anthropic、Google 原厂文本模型条目，保存后立即重估历史记录。
- 首页、分析、项目、趋势及每日活动统一使用更新后的价格；自定义单价优先，更新失败保留上次价格。
- 保留未识别代理名、自部署模型及未知缓存写入期限为未计价；DeepSeek 按明确标注的峰时参考价估算，不作为历史账单。

## 8.0.0 · 2026-12-03

- 重整首页、用量分析、账号与额度、数据来源、客户端管理五个主要入口。
- 加入年度每日活动热力图、累计与峰值、活跃和连续天数统计。
- 恢复 Codex 登录账号一键切换与旧账号合并，分别显示当前登录和代理默认。
- 整合供应商、本地代理、MCP、Skills、提示词、插件及请求诊断。
- 统一主题、筛选交互、18 个客户端品牌图标和首页快捷入口。
- 发布 Windows x64、macOS Apple Silicon 与 Intel 安装包；Mac 包使用 ad-hoc 签名，未经过 Apple 公证。
- 更新主说明、安装升级和统计口径说明，补充新版原生截图。

[下载与完整版本说明](https://github.com/lkun45598-lgtm/TokenVane/releases/tag/v8.0.0)

旧 TokenVane 版本见 [历史 Releases](https://github.com/lkun45598-lgtm/TokenVane/releases)。CC Switch 自身的历史变更见 [上游 Releases](https://github.com/farion1231/cc-switch/releases)。
