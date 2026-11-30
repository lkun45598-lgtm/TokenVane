# Claude Code 接入

本机 Claude Code 与服务器 Claude Code 都进入统一的“用量统计”，客户端名称为 Claude Code；模型保留日志实际名称，使用第三方模型时不会被改名为 Claude。

## 本机用量

在“数据源”自动发现当前用户的 `~/.claude/projects`。支持 `CLAUDE_CONFIG_DIR`、主目录下 Claude 命名的备份和迁移目录，以及 `~/.config/claude/projects`。在“自定义日志目录与 API 采集”可以填写多个 Claude 配置目录，每行一个，填写 `projects` 的上一级。

- 递归读取 JSONL，包含子代理目录；不执行 Claude Code，也不发起模型调用。
- 按实际响应 ID 去重流式片段和备份副本，四项计数取最终最大值；与服务器和 API 来源的相同响应继续参与跨来源去重。
- 分别统计未缓存输入、缓存读取、缓存写入和输出。嵌套 `iterations`、缓存 TTL 统计不重复相加。
- `<synthetic>` 等失败占位消息不计为真实模型用量。无 usage、无有效时间和损坏行会提示，其他有效行继续保留。
- 支持增量缓存。原文件损坏或删除时保留之前核验过的记录，不把暂时读不到的历史清零。
- `stats-cache.json` 的历史汇总单独展示，不混入可去重明细或小时图。
- 统计缓存只保存时间、项目、模型、响应标识和计数，不保存会话正文。

## Claude 订阅额度

入口：“账号与额度 → Claude Code”。先在 Claude Code 自身完成 `claude auth login`，再检测登录并刷新额度。无需本软件代管账号口令。

macOS 优先读取对应配置目录的 Claude Code 钥匙串项，Windows 从当前配置目录的 `.credentials.json` 中复用 `claudeAiOauth` 登录；也支持当前主配置的 `CLAUDE_CODE_OAUTH_TOKEN` 环境变量。多个手动配置的目录可以在页面选择。自动扫描的备份目录只用于历史统计，不会自动作为当前账号查询。参考：[Claude Code 身份认证](https://code.claude.com/docs/en/authentication)。

额度查询使用与 Claude Code 相同的兼容查询地址 `GET https://api.anthropic.com/api/oauth/usage`，仅向固定 Anthropic 地址发送登录凭据，不跟随重定向，不生成回答，不自动刷新或改写 Claude 登录。该查询地址没有稳定公开 API 契约；这里的实现依据是 Claude Code 官方仓库中用户提供的[接口与响应记录](https://github.com/anthropics/claude-code/issues/13585)，不是 Anthropic 对第三方兼容性的承诺。

分别显示服务实际返回的 5 小时、每周总量和模型专项额度及重置时间。缺失窗口、未知比例和失败查询不会显示成零或无限额度；过了重置时间的旧记录会提示重新查询，不推算新余额。额度不是本机 Token 总量，也不与模型单价估价相加。Claude 官方状态栏也提供这些额度字段，参见[额度字段说明](https://code.claude.com/docs/en/statusline)。

API Key、第三方服务、Bedrock 等登录不等于 Claude 订阅，不能据此查询 Claude 订阅额度。这些客户端日志仍可统计。凭据过期或没有查询权限时，需要在 Claude Code 重新登录。

查询失败保留同一账号的上次成功结果；缓存按配置目录和登录凭据指纹隔离，换账号或退出后不会沿用另一个账号的额度。缓存不保存 OAuth Token。遇到 HTTP 429 遵守重试间隔，保留上次结果。

## 验证范围

提供真实 Tauri 隔离用例，覆盖流式和副本去重、子代理、第三方模型、历史汇总、损坏和删除保留，以及未登录、额度返回、限流、换账号和凭据过期。开发机没有可用的 Claude 订阅登录，因此没有把夹具通过称为真实订阅账号验收。
