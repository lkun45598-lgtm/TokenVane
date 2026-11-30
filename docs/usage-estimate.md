# 统一用量估价

顶部时间控制支持日、周、月、年、近24小时和全部历史，详见 [时间视图说明](time-views.md)。日视图按小时展示；各统计卡片与下钻页面使用同一时间范围。

本机数据包含 Codex、Antigravity 和 DeepSeek Harness。DeepSeek Harness 使用独立的 `deepseek-local` 来源，统一归入「本机」，可按客户端、项目和模型筛选；读取规则见 [DeepSeek Harness 接入说明](deepseek-harness-usage.md)。

当前分层工作台将界面分为四个主要入口：

- **总览**：统一明细 Token、USD 估价、单价覆盖率、机器概况和客户端构成。
- **用量探索**：机器 → 客户端 → 项目 → 模型，在同一份快照中逐层下钻，顶部路径可返回。
- **数据源**：目录范围、每个客户端的最新日期、同步连接、错误和单独保存的历史汇总。
- **价格管理**：公开参考价与按来源 / 模型保存的自定义价。

本机 Codex 原有会话、模型、项目、按日与按月页面保留在可展开的次级工具分组。首次打开进入总览，之后记住上次页面。跨来源页面共用一份用量状态，避免每页独立加载产生口径分裂。

默认查看全部已采集明细，金额单位 USD。长时间趋势按实际跨度自动选择日、周或月汇总，并填补中间空白区间；汇总不改变 Token 或金额总计。

金额表示这些 Token 按模型公开参考单价折算的价值，不是实际付款。账号统一标记「未归属」：当前日志不足以可靠判断计费账号，不能归到正在登录的账号。

## 价格与覆盖率

每条记录拆成四项：未缓存输入、缓存读取、缓存写入、输出。思考 Token 已包含在输出，不重复加。

- 价格核验日期为 **2026-11-29**。所有历史记录按这份价格快照重估，不追溯价格调整；软件不自动抓取新的官方价格。
- 默认采用 Standard 公开参考价，不推断 Fast、Batch、地域、优惠或实际供应商价格。模型厂商不等于计费供应商。
- 对已知的长上下文档位，使用记录的总输入量（含缓存）选择价格。Codex 累计差值可能跨请求，档位也存在估算误差。
- 缓存写入保留时长没有可靠记录时，该部分留作未计价。可以在价格设置明确采用短时或长时缓存参考价，也可以手填。
- Qwen3.5-9B、codex-auto-review、Antigravity 内部名或代理别名不会自动匹配相似模型。没有明确单价就显示未计价。
- 总额只包含已计价部分。覆盖率 = 已有单价的 Token / 已读取并去重的 Token，**不是日志采集完整率**。
- 不含工具调用、缓存存储、订阅或 GPU 成本。没有 usage 的请求无法补齐。

价格来源：

- [OpenAI Standard 价格](https://developers.openai.com/api/docs/pricing.md)
- [GPT-5-Codex](https://developers.openai.com/api/docs/models/gpt-5-codex)、[GPT-5.1-Codex](https://developers.openai.com/api/docs/models/gpt-5.1-codex)、[GPT-5.2-Codex](https://developers.openai.com/api/docs/models/gpt-5.2-codex)
- [Anthropic 模型、缓存读写价格](https://platform.claude.com/docs/en/about-claude/pricing)
- [Gemini Developer API 价格](https://ai.google.dev/gemini-api/docs/pricing)

内置表仅精确匹配已核验的模型名，不调用旧仪表盘的模糊匹配逻辑。Claude Haiku 4.5 的日期版本有显式条目，其余未知后缀不推断。

## 自定义价格

进入「价格管理」中的「价格设置」，选择来源和日志模型名，填写四项 USD / 百万 Token 单价及依据备注。空白 = 未知，0 = 明确零价。按「保存并重新估价」后生效，重启仍保留。

也可主动选择一个参考模型套用其单价，适用于用户已经确认对应关系的别名。软件不会自行确认这种映射。

自定义价格按**来源 + 模型名**保存，对该组全部日期生效，采用固定单价，不再应用自动长上下文档位。恢复公开参考价会移除此组自定义单价；未知模型恢复后仍未计价。

配置文件：`%APPDATA%\com.ccusage.codex.desktop\estimate-rates-v1.json`。不保存凭据或对话正文。

## 跨来源去重

先去重再筛选，避免切换筛选条件改变同一记录的归属。

1. 有 `response:` 标识的 API / Claude / Antigravity 记录，按响应标识跨来源合并；流式分段保留各分项最大值。
2. Codex 使用会话标识、累计计数及计数重置周期定位同一记录，与远端采集器规则一致。恢复片段首条优先读取 `last_token_usage`，后续按累计差值计数。
3. 同一记录优先归本机来源；其余按来源标识排序，归最前的一项。来源汇总可以相加，服务器或 Antigravity 单独页面仍保留各自口径。
4. 缺少可靠标识的路径 / 行号回退记录仅在来源内去重；相同 Token 数不能证明是副本。相同标识但模型冲突时分别保留并警告。

去重只能识别保留下来的标识。被重写标识的副本、部分恢复轨迹、计数重置片段仍可能无法完全匹配。

## 读取与刷新

本机 Codex 只提取统计元数据，首次扫描建立独立增量缓存 `estimate-local-v1.json`；此后按大小与修改时间复用。切换 Codex 目录或时区会重建当前目录缓存。日志暂时不可见时保留已有缓存并警告，不清理原始文件。

本机 Antigravity 仅读 SQLite 元数据，包含 WAL 已提交记录，沿用原有响应去重和日期规则。不会查询额度、认证信息或步骤正文。

远端只读取已经同步到本机的快照，显示各来源数据时间。「刷新用量快照」重新读取本机数据与远端快照；更新服务器数据需去「服务器用量」同步。

本机新估价与旧仪表盘的 Codex 解析和价格来源不同，数值可能不同。新页会合并重复累计快照并明确未计价用量；旧页保持既有功能。

## 验证入口

- `src/lib/unified-usage.test.ts`：四项计价、空价与零价、上下文档位、ID 去重、筛选和分项对账。
- `wdio.estimate.conf.ts`：隔离本机 JSONL、远端快照、Antigravity SQLite 的真实 Tauri IPC 验收，包括价格保存、重启和浅深色截图。
- `CODEX_USAGE_ESTIMATE_LIVE_SNAPSHOTS` 指向现有远端快照目录，可复核真实服务器缓存。
- `CODEX_USAGE_ESTIMATE_REAL_LOCAL=1` 额外读取本机真实 Codex / Antigravity，应用数据仍隔离在 `.ui-e2e/estimate-live/data`。

测试副本只包含统计字段，目录被 Git 忽略。Windows GNU 原生构建仍使用项目现有 `native-build.ps1`，不要并行执行两份构建。
