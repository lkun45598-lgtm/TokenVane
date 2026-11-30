# 本机 DeepSeek Harness 用量

入口：**总览 → 本机 → DeepSeek Harness → 项目 → 模型**。同时参与总览、趋势、客户端占比与统一价格管理；「数据源」显示扫描目录和异常。

读取当前用户的 `.dsh/sessions/**/session.v4.jsonl.zstd`、`.jsonl.zst` 和未压缩的 `session.v4.jsonl`。只保存请求时间、模型、工作目录、消息标识及 Token 计数，不读取 `.credentials.yaml`，不保存提示词、回答或流式内容。

## 计数规则

- 连续解码所有 Zstandard 数据块。每个文件的首块通常只有会话头，不能读完首块就结束。
- 只计 `assistant/message` 和 `assistant/attempt` 的 `data.usage`；`data.stream` 中重复出现的同一用量不再相加。
- 四项计数为 `inputTokens`、`cacheReadTokens`、`cacheWriteTokens`、`outputTokens`。在已核验的 v4 格式中，它们互不重叠；`inputTokens` 不再扣缓存。若有 `totalTokens`，须与四项之和一致，否则提示异常。
- 使用消息 ID 去重会话副本；没有消息 ID 时使用会话 ID 和事件 seq。独立子会话中的新消息正常计入。
- 模型取实际 `request/context.model`，不把点击过的模型选项当作实际调用模型。日期来自该条记录的毫秒时间戳，按应用时区分组；项目来自会话 `cwd`。
- 缓存按文件大小和修改时间增量更新。部分记录损坏时保留有效记录，后续读取失败或原文件暂时消失时保留先前已核验计数并显示提示。

## 范围和价格

失败或中断请求没有返回 usage 时，无法恢复其 Token；标题生成、搜索等辅助调用若没有独立用量数据也不估造。显示的总量仅覆盖已留存、可核验的日志。

`deepseek-flash` 等日志原名保留，不自动映射成其他 API 模型。没有精确匹配的公开参考价时显示「未计价」，可在「价格管理」选择「本机 DeepSeek Harness」对应模型，填写四项 USD / 百万 Token 单价与依据。未计价不等于免费，估价不代表订阅费用或真实账单。

2026-11-29 本机核查时，8 个文件中有 6 个包含用量，得到 539 条助手记录、74,574,612 Token。此数值是该次读取的快照，后续使用会增长。
