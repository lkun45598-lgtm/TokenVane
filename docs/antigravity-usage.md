# 本地 Antigravity 用量与额度

分层工作台版：历史 Token 在“总览”及“用量探索 → 本机 → Antigravity”查看；侧栏“Antigravity 额度”专门显示模型可用额度与重置时间。下文的数据读取规则仍适用。

侧栏打开 **Antigravity**。此页独立统计本机 Antigravity / Antigravity IDE，不加入 Codex 本地用量或服务器总量。

- **本地用量**：总 Token、输出、缓存读写、每日趋势、模型和项目明细。支持日期、模型和项目筛选。
- **账户额度**：按模型显示剩余比例和重置时间；显示上次成功查询时间。多个模型可能共享额度，不能把这些比例相加，也不能据此推算剩余 Token。
- 打开本页时刷新，保持本页打开时每五分钟刷新；两个刷新按钮可分别操作。查询额度需要本机 Antigravity 已打开并登录，本地历史用量不需要运行 Antigravity。

## 用量来源

默认只读检查当前 Windows 用户的目录：

```text
%USERPROFILE%\.gemini\antigravity\conversations\*.db
%USERPROFILE%\.gemini\antigravity-ide\conversations\*.db
```

使用 SQLite 只读连接和一致性读事务，包含尚在 WAL 中的已提交记录。只查询 `gen_metadata`、`steps.metadata` 和项目元数据；不查询 `step_payload` 或搜索正文表。生成元数据本身是包含其他信息的 Protobuf blob，程序仅提取时间、模型、项目、响应标识和 Token 字段，不展示、另存或上传其中的对话文本。

字段依据本机 Antigravity 安装程序附带的 Protobuf 描述核对：

- `CortexStepGeneratorMetadata.chat_model` → `ChatModelMetadata.usage`。
- `CortexStepMetadata.model_usage` → `ModelUsageStats`。
- 同一响应通常在生成记录和步骤记录中各有一份。按响应 ID 跨记录、跨数据库去重，同项计数取最大值；没有响应 ID 时优先使用 execution ID。两者都缺失时仅按会话和记录位置区分，无法证明无标识导出副本是否重复。
- 日期优先取生成开始时间；缺失时使用该生成记录明确关联的步骤时间。步骤记录使用自己的创建时间。不用文件修改时间代替调用日期。
- 输入 = `input_tokens` + `cache_read_tokens` + `cache_write_tokens`；总量 = 输入 + `output_tokens`。思考和回复输出的细分字段不再相加。
- 模型优先使用生成元数据的实际响应模型名；缺失时保留日志中的模型编号，如 `model-1319`，不猜名称。

范围限于当前用户已保留的 SQLite 会话。备份目录不主动扫描；删除的历史、未保存的 usage 和旧版 `.pb` 文件不补估。数据库损坏、结构不兼容或元数据不完整时列出警告，该文件不计入本次总量；其他可读会话仍展示。未找到记录不能证明从未使用。

## 额度来源与隐私

程序从上述应用自己的 `daemon/hub_*.json` 读取运行中本地服务的位置，在内存中使用其本机 CSRF 信息，仅向 `127.0.0.1` 的 `GetUserStatus` 只读接口请求账户状态。禁用代理和重定向，不向外部地址发送该信息。

仅保留模型标签、模型标识、剩余比例、重置时间、计划名称和查询时间。原始状态中可能包含账户身份信息；不保存原始响应、邮箱、认证头或本机 CSRF 信息。额度缓存位于：

```text
%APPDATA%\com.ccusage.codex.desktop\antigravity-quota-v1.json
```

查询失败保留上次额度，明确提示可能已变化。空额度对象显示“未知”；有有效重置时间但零比例被 Proto JSON 省略时按零处理。每个模型只显示接口实际提供的一个比例与重置时间，不虚构额外的五小时或周额度窗口。

这是对本机应用当前数据结构的读取，Antigravity 更新可能改变格式或接口；失效时显示错误或警告，不把读取失败伪装为零消费。官方额度说明参考：[Plans](https://antigravity.google/docs/plans)、[Model quotas](https://antigravity.google/docs/cli/commands/usage)。

## 验证

- 原生 WDIO 隔离夹具验证生成 / 步骤 / 导出副本去重、关联步骤日期、缓存分项、损坏数据库警告、未知和零额度、缓存不含账户身份与认证信息。
- 真实本机数据库与独立 Python 只读计算交叉核对；真实本机额度接口验证。
- 前端检查筛选、图表缓存不重复叠加、查询失败保留上次额度与用量、空数据提示，以及浅深色 1100 / 1440 宽度。

```powershell
pnpm exec wdio run ./wdio.antigravity.conf.ts
```

默认只使用隔离夹具。设置 `CODEX_USAGE_ANTIGRAVITY_LIVE=1` 后才读取实际目录；此模式的数值交叉核对文件由本机独立核查脚本提供，不随软件分发。正式版不接受测试目录环境变量。
