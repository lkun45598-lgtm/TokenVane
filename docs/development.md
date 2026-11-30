# TokenVane 开发说明

## 环境与运行

需要 Node.js 24 LTS（24.15+）或 26+、pnpm 10、Rust 稳定版和对应平台的 Tauri 依赖。macOS 需要 Xcode 命令行工具；Windows 需要 C++ 工具链和 WebView2 Runtime。

构建配置位于 `config/`，原生回归配置位于 `e2e/config/`。

仓库使用 sccache；未安装时先清空当前终端的 `RUSTC_WRAPPER`：

```powershell
# PowerShell
$env:RUSTC_WRAPPER = ''
```

```bash
# macOS / POSIX shell
export RUSTC_WRAPPER=''
```

```bash
pnpm install --frozen-lockfile
pnpm dev:app
```

`pnpm dev` 只启动前端，不能验证 Rust IPC、系统凭据或本机日志读取。

## 检查与测试

```bash
pnpm typecheck
pnpm test
python -m unittest discover -s scripts -p 'test_*.py'
cargo test --manifest-path src-tauri/Cargo.toml --locked
```

提交前按仓库指引运行完整 `rtk proxy pnpm typecheck`，其中包含应用和 e2e 类型检查。Rust 测试使用当前平台的原生工具链；不能将另一平台上的编译结果当作原生行为验收。

2026-11-30 仓库清理前的全量前端基线为 602 项：568 项通过，`src/App.test.tsx` 中 34 项旧导航与页面状态断言失败。此次清理保留这些测试及应用源码；全量测试仍会报告失败，需要单独迁移断言。当前统一用量逻辑的 26 项专项测试通过，不能将此结果当作全量通过。

桌面回归必须通过 WDIO 启动真实 Tauri 应用：

```bash
pnpm test:e2e:build
pnpm exec wdio run ./e2e/config/wdio.tokenvane.conf.ts
pnpm exec wdio run ./e2e/config/wdio.universal.conf.ts
pnpm exec wdio run ./e2e/config/wdio.claude.conf.ts
pnpm exec wdio run ./e2e/config/wdio.platform.conf.ts
```

这些用例使用隔离的合成日志和账号响应。`.ui-e2e/` 保存测试数据，`docs/design/` 保存临时截图，均不提交。README 的公开示例由 `e2e/config/wdio.readme.conf.ts` 生成到 `docs/images/`。

自定义工具链或目标目录可使用 `TOKENVANE_E2E_BINARY` 指定原生测试程序的绝对路径。真实账号与服务器回归仅在明确设置对应 live 环境变量时运行，不应在普通 CI 中启用。

## 构建与分发

```bash
# Windows：生成当前用户安装程序
pnpm tauri build --target x86_64-pc-windows-msvc

# Apple Silicon；Intel 改为 x86_64-apple-darwin
bash scripts/package-tokenvane-macos.sh aarch64-apple-darwin
```

GitHub Actions 保留 Windows 安装包构建和 macOS 双架构验收两个入口。工作流只上传 Artifacts，不自动发布 Release。当前采用完整安装包更新，不生成 Tauri 自动更新签名产物。

`scripts/package-tokenvane.ps1` 是现有 Windows GNU 便携包的组装工具，需要已经生成的 EXE、WebView2 Loader 和本地 Cargo 缓存。普通 Windows 开发者优先使用上面的 MSVC/Tauri 构建命令。

macOS 默认是 ad-hoc 签名验收包；Developer ID 签名与 Apple 公证的配置见 [macOS 说明](macos.md)。

版本号由 `package.json`、`src-tauri/Cargo.toml`、`src-tauri/tauri.conf.json` 和对应锁文件保持一致。应用继续使用 `com.ccusage.codex.desktop` 存储标识，避免升级丢失用户配置。
