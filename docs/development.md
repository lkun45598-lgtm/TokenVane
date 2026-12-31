# 开发与构建

## 环境

发布流程使用 Node.js 22、pnpm 10.12.3 和 Rust 1.95；具体依赖由 `package.json`、`pnpm-lock.yaml` 和 `src-tauri/Cargo.lock` 固定。

需要平台对应的 Tauri 2 原生依赖。Windows 构建需要 C/C++ 工具链和 WebView2；macOS 需要 Xcode Command Line Tools。当前官方安装包只提供 Windows x64、Mac arm64 和 Mac x64。

## 常用命令

在包含 `package.json` 的项目根目录执行以下命令。

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm run test:unit --minWorkers=1 --maxWorkers=2 --testTimeout=30000 --hookTimeout=30000
python3 -B -m unittest discover -s tests -p 'test*.py'
pnpm dev
```

`pnpm run test:tokenvane` 只跑统计与账号相关的子集。完整前端测试包含[平台检查](../.github/workflows/ci.yml)的路径、标签和任务分流。Windows 需要 Git Bash，可以用 `BASH_EXECUTABLE` 指向安装的 bash.exe。测试会在临时目录用模拟的 PR 数据执行流程中的脚本。

## 源码与构建

客户端管理、用量统计、同步和代理实现均在本目录。前端代码在 `src/`，原生实现和依赖锁在 `src-tauri/`，无需下载其他应用源码或应用补丁。直接修改源文件，使用 `pnpm dev` 热更新。

从项目根目录启动生产构建。

```bash
pnpm run build:renderer
pnpm tauri build --no-bundle
```

完整类型检查包括应用与 E2E，不能仅以渲染页面构建成功代替。前端检查清单以 [源码检查流程](../.github/workflows/tokenvane-checks.yml) 为准。

## 代码位置

下表列出主要源码目录。

| 路径 | 用途 |
| --- | --- |
| `src/tokenvane/` | 用量首页、分析、每日活动及数据来源界面 |
| `src-tauri/src/tokenvane/` | 日志读取、统计元数据迁移、SSH 采集与原生账号切换 |
| `src/components/`、`src-tauri/src/services/` | 客户端管理、账号、MCP、Skills 等能力 |
| `src/clients/`、`src-tauri/src/studio/` | 独立配置库、备份与恢复 |
| `src-tauri/src/proxy/` | 本地代理、路由与请求处理 |
| `tests/`、`e2e/` | 前端检查和隔离原生回归 |
| `scripts/` | 构建、打包及分发包验证 |

应用配置位于用户目录 `~/.tokenvane`，用量元数据位于其 `usage` 子目录。界面默认先展示用量与额度；客户端管理是按需使用的辅助入口。跨设备用量与代理请求诊断不合并总量。

用 `python3 scripts/measure-source.py <源码包.zip>` 复核源码物理行和字节。用 `node scripts/compare-analytics.cjs <包含8051adf的本地Git仓库>` 从该提交读取基准实现，对照合成用量数据。基准仓库仅用于测量，构建和运行不依赖它。

## 原生回归

回归必须使用临时客户端目录、合成账号和本地模拟服务。禁止用测试去切换真实账号或改写个人客户端配置。

在项目根目录执行。可选的 Tauri mock 测试需要先下载依赖，再执行缓存适配脚本。

```bash
cargo fetch --manifest-path src-tauri/Cargo.toml --locked
python3 scripts/prepare-native-tests.py
cargo test --manifest-path src-tauri/Cargo.toml --locked --lib -- --test-threads=1
cargo test --manifest-path src-tauri/Cargo.toml --locked --test integration -- --test-threads=1
```

该脚本仅补充本机 Cargo 缓存中 Tauri 2.10.3 测试构造器缺少的默认字段，不改生产运行代码。

E2E 需要先生成 `dist-e2e`，使用 `e2e,tauri/custom-protocol` 特性构建原生程序，并将 `TAURI_CONFIG` 的 `build.frontendDist` 设为 `../dist-e2e`。`TOKENVANE_E2E_BINARY` 指向该测试程序，之后执行：

```bash
pnpm exec wdio run e2e/wdio.conf.ts
pnpm exec wdio run e2e/wdio.conf.ts --spec e2e/pricing.spec.ts
pnpm exec wdio run e2e/wdio.conf.ts --spec e2e/studio.spec.ts
```

完整命令、隔离钥匙串与环境设置见 [Mac 构建流程](../.github/workflows/tokenvane-macos.yml)。生产打包前应清除 E2E 的 `TAURI_CONFIG` 环境变量。

## Windows 便携包

使用 Windows x64 GNU 工具链。将同一工具链的 `objdump.exe` 和运行库目录加入 PATH，把 `WebView2Loader.dll` 放在编译产物旁。用 PowerShell 7 在项目根目录执行，指定新的输出目录。

```powershell
./scripts/package-windows.ps1 -Binary ./src-tauri/target/x86_64-pc-windows-gnu/release/cc-switch.exe -Output ./dist-windows/TokenVane
```

压缩整个 TokenVane 目录，保留 DLL、使用说明、许可和采集工具。

## macOS 分发包

在对应架构的 Mac 上从项目根目录运行打包脚本。

```bash
unset TAURI_CONFIG
bash scripts/package-tokenvane-macos.sh
```

脚本生成 DMG、ZIP 与 SHA-256，检查版本、bundle identifier、CPU 架构、许可资源和签名，并启动最终 `.app` 验证隔离存储。默认使用 ad-hoc 签名，未经过 Apple 公证。

Windows 已验证的 GNU 发布构建使用 `CARGO_PROFILE_RELEASE_LTO=false` 和 `CARGO_PROFILE_RELEASE_CODEGEN_UNITS=256`，保留 `opt-level=s` 与符号裁剪。

## 发布和应用内更新

先创建 GitHub 草稿，所有平台验证通过且资产齐全后再发布正式版 `vX.Y.Z`。应用仅安装同一仓库的稳定版，按运行架构选择 `TokenVane-X.Y.Z-{Windows-x64,macOS-arm64,macOS-x64}.zip`。保持包名及目录结构，另附 Mac DMG 和校验文件。

安装前重新获取 Release 资产的 SHA-256，拒绝已撤回的版本和校验不符的文件。Windows 检查 EXE、架构和清单，macOS 检查 bundle 身份、版本、架构和签名。SHA-256 用于完整性检查，发布源仍依赖 GitHub 仓库权限。目录不可写时请手动安装。

在程序同一文件系统暂存，替换出错时回滚已移动文件。成功后旧文件在 Windows 程序目录或 Mac 应用旁的 `.tokenvane-backup-*/previous`。备份只含程序，若新版本升级了数据库，请勿直接用旧版打开。

## 8.0.0 验证记录

- 完整应用和 E2E 类型检查、120 项相关前端测试通过。
- Windows 最终 EXE 验证账号合并、实际文件切换、重启、导航、筛选、主题、18 个品牌 Logo 和快捷入口；ZIP 完整性与哈希对应到该 EXE。
- Mac 两种架构各通过 16 项相关原生测试和 5 项 UI 回归，覆盖用量筛选、主题持久化、真实本地代理转发与恢复、MCP / Skills 写入及 Codex 登录切换。
- 最终 Mac 包通过签名、DMG 完整性和 `.app` 启动检查。

[Mac 验证运行](https://github.com/lkun45598-lgtm/TokenVane/actions/runs/47052868077) · [8.0.0 Release](https://github.com/lkun45598-lgtm/TokenVane/releases/tag/v8.0.0)

这些检查使用合成账号，不代表逐一验证所有真实供应商的在线授权。

## 上游资料

客户端管理基于 CC Switch 4.0.46，原始版本为 `5637b12ec3161be8c61927b29ecec1a44f76cd2d`。底层设计与专门路由操作可在 [对应版本的上游文档](https://github.com/farion1231/cc-switch/tree/5637b12ec3161be8c61927b29ecec1a44f76cd2d/docs) 查阅，其产品界面可能与 TokenVane 不同。

版权与许可见 [LICENSE](../LICENSE) 和 [第三方署名](../THIRD_PARTY_NOTICES.md)。
