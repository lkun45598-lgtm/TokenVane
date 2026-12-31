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
$objdump = (Get-Command objdump.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
$runtimeDir = Split-Path -Parent $objdump
$binaryDir = Split-Path -Parent (Resolve-Path -LiteralPath $Binary).Path
$queue = [Collections.Generic.Queue[string]]::new()
$queue.Enqueue((Resolve-Path -LiteralPath $Binary).Path)
$seen = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
while ($queue.Count) {
    $file = $queue.Dequeue()
    # Pass a relative filename to GNU tools so non-ASCII parent paths work.
    Push-Location -LiteralPath (Split-Path -Parent $file)
    try {
        $imports = & $objdump -p (Split-Path -Leaf $file)
        if ($LASTEXITCODE -ne 0) { throw "Cannot inspect imports: $file" }
    } finally { Pop-Location }
    foreach ($line in $imports) {
        if ($line -notmatch 'DLL Name:\s*([\w+.-]+\.dll)\s*$') { continue }
        $dll = $Matches[1]
        if (!$seen.Add($dll) -or $dll -match '^(api|ext)-ms-') { continue }
        $runtime = Join-Path $binaryDir $dll
        if (!(Test-Path -LiteralPath $runtime -PathType Leaf)) { $runtime = Join-Path $runtimeDir $dll }
        if (Test-Path -LiteralPath $runtime -PathType Leaf) {
            Copy-Item -LiteralPath $runtime -Destination (Join-Path $Output $dll)
            $queue.Enqueue($runtime)
        } elseif ($dll -ieq 'WebView2Loader.dll' -or !(Test-Path -LiteralPath (Join-Path ([Environment]::SystemDirectory) $dll))) {
            throw "Missing $dll. Place it next to the binary or use objdump from the matching GNU toolchain."
        }
    }
}
$packageTools=Join-Path $Output 'api-tools'
New-Item -ItemType Directory -Path $packageTools -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $packageRepo 'scripts\remote_usage_collector.py') -Destination $packageTools
Copy-Item -LiteralPath (Join-Path $packageRepo 'scripts\api_usage_proxy.py') -Destination $packageTools
$packageNotes=@"
TokenVane $packageVersion

请完整解压，保留同目录 DLL，运行 TokenVane.exe。需要 WebView2 Runtime。
请先退出其他版本并备份 .tokenvane 和 .tokenvane-studio。不要覆盖原安装目录。
主库使用 .tokenvane。在“客户端管理 → 独立配置库”访问 .tokenvane-studio。两处写入同一套客户端文件。
从 8.0.1 或更早版本升级，请退出旧版后手动安装。
在“设置 → 关于”检查更新或关闭提醒。先下载并校验，再确认安装并重启。
更新需要程序目录可写。旧版文件保留在同目录 .tokenvane-backup-*/previous 中。

• 数据来源　检查本机日志，按需接入 API 或 SSH 服务器。
• 首页 → 全部历史模型　查找旧模型，展开查看各来源用量。
• 数据来源 → 模型单价　更新参考价或填写自定义价。未计价的 Token 仍计入用量，费用以服务商账单为准。
• 账号与额度　切换 Codex 登录后，重启已打开的客户端。
• 客户端管理　切换供应商或启用代理会修改目标客户端的配置。

项目主页与更新　https://github.com/lkun45598-lgtm/TokenVane
基于 CC Switch 构建。许可和署名见 LICENSE、THIRD_PARTY_NOTICES.md。
"@
[IO.File]::WriteAllText((Join-Path $Output '使用说明.txt'),$packageNotes,[Text.UTF8Encoding]::new($true))
$packageHash=(Get-FileHash -LiteralPath (Join-Path $Output 'TokenVane.exe') -Algorithm SHA256).Hash
$packageManifest=[ordered]@{version=$packageVersion;upstream='5637b12ec3161be8c61927b29ecec1a44f76cd2d';sha256=$packageHash;files=@(Get-ChildItem -File -LiteralPath $Output | Select-Object -ExpandProperty Name)}
[IO.File]::WriteAllText((Join-Path $Output 'build-manifest.json'),($packageManifest|ConvertTo-Json -Depth 5),[Text.UTF8Encoding]::new($false))
Write-Output ($packageManifest|ConvertTo-Json -Depth 5)
