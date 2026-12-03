# 应用内更新摘要

本目录的 JSON 是应用内更新弹窗的数据，由 `src/lib/whatsNew.ts` 在构建时打包。保留已有条目及结构，避免影响读取和相关测试；上游历史正文通过上游文档查询。

每个文件以版本号命名，包含 `version` 和 `items`。每条摘要含 `type`（`new`、`fix`、`improve`）及 `zh`、`zh-TW`、`en`、`ja` 四种语言。

每版最多 4 条；每条中文与繁中最多 40 字、日文最多 50 字、英文最多 100 字符。纯构建变更可使用空 `items` 数组。格式由 `tests/config/whatsNewEntries.test.ts` 检查。

当前 TokenVane 的正式版本说明见 [更新记录](../../CHANGELOG.md) 与 [Releases](https://github.com/lkun45598-lgtm/TokenVane/releases)。
