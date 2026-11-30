param([string]$Workspace = 'D:\Token统计软件', [switch]$WorkspaceEdition, [switch]$DeepSeekEdition, [switch]$TimeViewsEdition)
$ErrorActionPreference = 'Stop'
if($TimeViewsEdition){$DeepSeekEdition=$true}
if($DeepSeekEdition){$WorkspaceEdition=$true}
$repo = Split-Path $PSScriptRoot -Parent
$binary = Join-Path $repo 'src-tauri\target\x86_64-pc-windows-gnu\release\codex-usage-desktop.exe'
$runtime = Join-Path $Workspace '.tools\cargo\registry\src\index.crates.io-1949cf8c6b5b557f\webview2-com-sys-0.39.1\x64\WebView2Loader.dll'
if (!(Test-Path -LiteralPath $binary) -or !(Test-Path -LiteralPath $runtime)) { throw 'Build the production EXE and provide its WebView2 runtime first.' }
$output = Join-Path $Workspace $(if($TimeViewsEdition){'Codex Usage Desktop 时间视图版'}elseif($DeepSeekEdition){'Codex Usage Desktop 分层工作台版 DeepSeek'}elseif($WorkspaceEdition){'Codex Usage Desktop 分层工作台版'}else{'Codex Usage Desktop 统一估价版'})
$archive = Join-Path $Workspace $(if($TimeViewsEdition){'Codex-Usage-Desktop-7.3.0-TimeViews-Windows-x64.zip'}elseif($DeepSeekEdition){'Codex-Usage-Desktop-7.3.0-Workspace-DeepSeek-Windows-x64.zip'}elseif($WorkspaceEdition){'Codex-Usage-Desktop-7.3.0-Workspace-Windows-x64.zip'}else{'Codex-Usage-Desktop-7.3.0-Estimate-Windows-x64.zip'})
if ((Test-Path -LiteralPath $output) -or (Test-Path -LiteralPath $archive)) { throw 'Delivery already exists. Preserve it and choose a new output name.' }
New-Item -ItemType Directory -Path $output | Out-Null
Copy-Item -LiteralPath $binary -Destination (Join-Path $output 'Codex Usage Desktop.exe')
Copy-Item -LiteralPath $runtime -Destination $output
Copy-Item -LiteralPath (Join-Path $repo 'LICENSE') -Destination (Join-Path $output 'LICENSE.txt')
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'Start-Servers.ps1') -Destination $output
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'Start-Servers.cmd') -Destination (Join-Path $output '启动用量统计.cmd')
foreach ($item in @(@('server-usage.md','服务器统计与API接入.md'),@('antigravity-usage.md','Antigravity接入说明.md'),@('usage-estimate.md','统一用量估价说明.md'))) {
    Copy-Item -LiteralPath (Join-Path $repo "docs\$($item[0])") -Destination (Join-Path $output $item[1])
}
if($DeepSeekEdition){Copy-Item -LiteralPath (Join-Path $repo 'docs\deepseek-harness-usage.md') -Destination (Join-Path $output 'DeepSeek Harness 接入说明.md')}
if($TimeViewsEdition){Copy-Item -LiteralPath (Join-Path $repo 'docs\time-views.md') -Destination (Join-Path $output '时间视图说明.md')}
$api = Join-Path $output 'api-tools'
New-Item -ItemType Directory -Path $api | Out-Null
foreach ($name in @('api_usage_proxy.py','remote_usage_collector.py')) { Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination $api }
$notes = @'
Codex Usage Desktop 7.3.0 · 统一估价版

完整解压后双击 Codex Usage Desktop.exe。需要更新服务器日志时，使用「启动用量统计.cmd」在自己的终端解锁 SSH。
侧栏「用量估价」查看所有已接入来源的 USD 估价、计价覆盖率、来源与模型明细和自定义价格。
公开价格核验于 2026-11-29；估价不是实际账单。未计价部分不会按免费处理，未知缓存时长的写入 Token 默认未计价。
服务器数据来自最近同步快照；需要更新时到「服务器用量」同步。账号无法确认时标记未归属。
详细规则见「统一用量估价说明.md」。原有本地统计、服务器统计与 Antigravity 功能保留。

旧版目录和压缩包保留。本版与旧版共用原有应用数据；新增价格和本机估价缓存独立保存。
上游自动更新可能覆盖本地定制功能。
源码：D:\Token统计软件\codex-usage-desktop
'@
[IO.File]::WriteAllText((Join-Path $output '使用说明.txt'),$notes,[Text.UTF8Encoding]::new($true))
if($WorkspaceEdition){
    $workspaceNotes=@'
Codex Usage Desktop 7.3.0 · 分层用量工作台

完整解压后双击 Codex Usage Desktop.exe。需要服务器同步时，运行「启动用量统计.cmd」并在终端解锁 SSH。

总览：跨机器明细用量、USD 估价、单价覆盖率与趋势；长时间范围自动按周或月汇总。
时间视图：日、周、月、年、近24小时和全部历史；日视图按小时、周/月按天、年按月。可选日期和前后翻页，更多菜单保留最近N天和自定义范围。
用量探索：机器 → 客户端 → 项目 → 模型，顶部路径可以逐层返回。
数据源：同步状态、目录范围、各客户端的最新记录、读取异常与单独列出的历史汇总；可管理服务器连接。
价格管理：按来源和模型保存四项自定义单价。未知单价显示未计价，USD 估价不代表真实账单。
本机 Codex 工具：保留原有会话、模型、项目、按日、按月等工具，放在可展开的次级分组。
本机 DeepSeek Harness：读取 .dsh/sessions 的 v4 会话日志，支持多个 Zstandard 数据块；在本机客户端中筛选。原始模型名无已核验单价时显示未计价，可在价格管理中手动设置。

本版补扫 Claude 历史目录、保留迁移目录和用户项目中的实验日志；副本按响应 ID 去重。
文件内部分行损坏时保留有效记录，并继续提示异常。仅存 stats-cache 的历史汇总缺少逐条标识和日期，单独展示，不重复加入明细。
采集范围限于当前 SSH 用户可读的已留存日志；已删除日志和未返回 usage 的请求无法还原。

旧版程序与压缩包保留。各版本共用原应用数据。上游自动更新可能覆盖本地定制功能。
详见「服务器统计与API接入.md」「统一用量估价说明.md」。
'@
    [IO.File]::WriteAllText((Join-Path $output '使用说明.txt'),$workspaceNotes,[Text.UTF8Encoding]::new($true))
}
Compress-Archive -LiteralPath $output -DestinationPath $archive
$expected = (Get-FileHash -LiteralPath $binary -Algorithm SHA256).Hash
$actual = (Get-FileHash -LiteralPath (Join-Path $output 'Codex Usage Desktop.exe') -Algorithm SHA256).Hash
if ($expected -ne $actual) { throw 'EXE hash mismatch.' }
Get-Item -LiteralPath $archive | Select-Object FullName,Length
Write-Output "EXE SHA256: $actual"
