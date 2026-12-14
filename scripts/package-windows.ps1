param([Parameter(Mandatory=$true)][string]$Binary,[Parameter(Mandatory=$true)][string]$Output)
$ErrorActionPreference='Stop'
$packageRepo=Split-Path -Parent $PSScriptRoot
$packageVersion=(Get-Content -LiteralPath (Join-Path $packageRepo 'package.json') -Raw | ConvertFrom-Json).version
if (!(Test-Path -LiteralPath $Binary -PathType Leaf)) { throw "Native binary missing: $Binary" }
if (Test-Path -LiteralPath (Join-Path $Output 'TokenVane.exe')) { throw 'Choose a new output directory to preserve the previous package.' }
New-Item -ItemType Directory -Path $Output -Force | Out-Null
Copy-Item -LiteralPath $Binary -Destination (Join-Path $Output 'TokenVane.exe')
foreach ($packageName in @('LICENSE','THIRD_PARTY_NOTICES.md')) {
    Copy-Item -LiteralPath (Join-Path $packageRepo $packageName) -Destination (Join-Path $Output $packageName)
}
$packageQueue=[Collections.Generic.Queue[string]]::new()
$packageQueue.Enqueue($Binary.Replace('Token统计软件','TOKEN~1'))
$packageCopied=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
while ($packageQueue.Count -gt 0) {
    $packageFile=$packageQueue.Dequeue()
    $packageImports=& 'D:\msy64\ucrt64\bin\objdump.exe' -p $packageFile
    if ($LASTEXITCODE -ne 0) { throw "Cannot inspect imports: $packageFile" }
    foreach ($packageLine in $packageImports) {
        if ($packageLine -notmatch 'DLL Name:\s*(\S+)') { continue }
        $packageDll=$Matches[1]
        $packageRuntime=Join-Path 'D:\msy64\ucrt64\bin' $packageDll
        if ($packageDll -ieq 'WebView2Loader.dll') {
            $packageRuntime=Join-Path (Split-Path -Parent $Binary) 'WebView2Loader.dll'
            if (!(Test-Path -LiteralPath $packageRuntime)) {
                $packageRuntime='D:\Token统计软件\.tools\cargo\registry\src\index.crates.io-1949cf8c6b5b557f\webview2-com-sys-0.38.2\x64\WebView2Loader.dll'
            }
        }
        if ((Test-Path -LiteralPath $packageRuntime) -and $packageCopied.Add($packageDll)) {
            Copy-Item -LiteralPath $packageRuntime -Destination (Join-Path $Output $packageDll)
            $packageQueue.Enqueue($packageRuntime.Replace('Token统计软件','TOKEN~1'))
        }
    }
}
$packageTools=Join-Path $Output 'api-tools'
New-Item -ItemType Directory -Path $packageTools -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $packageRepo 'scripts\remote_usage_collector.py') -Destination $packageTools
Copy-Item -LiteralPath (Join-Path $packageRepo 'scripts\api_usage_proxy.py') -Destination $packageTools
$packageNotes=@"
TokenVane $packageVersion · CC Switch 整合版

完整解压后双击 TokenVane.exe，保留同目录 DLL。需要 Windows WebView2 Runtime。

默认进入「首页」：今天／本周／本月用量、估算费用、近 7 天趋势和账号额度。
主导航： 首页、用量分析、账号与额度、数据来源、客户端管理。
「用量分析」保留趋势与明细、每日活动；筛选按需展开。
本机日志与 SSH 连接统一在「数据来源」，模型单价从该页进入。
账号登录、订阅额度与补充余额统一在「账号与额度」，先选服务再查看。
供应商、代理、MCP、Skills、提示词、插件、会话和请求诊断统一在「客户端管理」。
「每日活动」显示年度热力图、累计 Token、单日峰值、活跃与连续天数；悬浮查看每天用量，点击日期进入明细。
热力图支持年份切换、设备／客户端／项目／模型筛选，以及 Token／估算费用切换。空白格表示未采集到记录。
首次启动会复制旧 TokenVane 已留存的统计快照、连接和价格，不改动旧文件。
新应用配置位于用户目录 .tokenvane；旧 TokenVane 与 CC Switch 的程序和数据保留。
新版会一次性合并旧版保存的 Codex 登录账号，按 workspace 和用户身份去重，保留已有新版凭据，旧文件不改。
「账号与额度」→「ChatGPT / Codex」：点击账号旁的「切换 Codex」更新本机登录；「Codex 当前账号」与「代理默认」分别标识。
切换后，已打开的 Codex CLI、桌面端或编辑器需重新启动后使用新账号；软件不会自动关闭正在工作的客户端。
若旧版导入失败，可在该账号页点击「导入旧版保存的 Codex 账号」重试；无效或缺少身份的凭据需重新登录。
当前直接切换支持本机文件式登录；钥匙串、临时凭据、WSL 和受管理策略限制的登录会给出原因，不静默改写其认证方式。
服务器自动同步在新应用中默认关闭，可在「数据来源」检查并启用。

设置 → 通用：浅色、深色、跟随系统；界面密度和缩放。
客户端管理：供应商配置与切换，以及支持客户端的直连 / 路由 / 聚合。
客户端管理中的 MCP、Skills：统一配置、按客户端启用、导入和安装管理。
管理区「请求与性能」展示代理请求、时延与会话分析；「用量分析」保持原统计口径。
两个页面的总量不能相加。模型价格估算不等于实际账单或订阅额度。
「数据来源」→「模型单价」→「更新参考价格」可独立刷新价格并重估历史记录，自定义价格优先。

原有本机、SSH 服务器、Antigravity、DeepSeek、Claude 与 API 日志仍按实际可读范围采集。
首次更换供应商或启用路由前，在界面查看目标客户端和配置变化。已有会话可能需要重启客户端才能采用新配置。

基于 CC Switch 4.0.46（5637b12），遵循 MIT 许可证；完整署名见随包说明。
这是本地整合版本，后续更新由 TokenVane 渠道提供。
"@
[IO.File]::WriteAllText((Join-Path $Output '使用说明.txt'),$packageNotes,[Text.UTF8Encoding]::new($true))
$packageHash=(Get-FileHash -LiteralPath (Join-Path $Output 'TokenVane.exe') -Algorithm SHA256).Hash
$packageManifest=[ordered]@{version=$packageVersion;upstream='5637b12ec3161be8c61927b29ecec1a44f76cd2d';sha256=$packageHash;files=@(Get-ChildItem -File -LiteralPath $Output | Select-Object -ExpandProperty Name)}
[IO.File]::WriteAllText((Join-Path $Output 'build-manifest.json'),($packageManifest|ConvertTo-Json -Depth 5),[Text.UTF8Encoding]::new($false))
Write-Output ($packageManifest|ConvertTo-Json -Depth 5)
