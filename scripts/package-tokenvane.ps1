param([string]$Workspace = (Split-Path (Split-Path $PSScriptRoot -Parent) -Parent),[switch]$DesktopEdition)
$ErrorActionPreference='Stop'
$repo=Split-Path $PSScriptRoot -Parent
$output=Join-Path $Workspace $(if($DesktopEdition){'TokenVane Desktop'}else{'TokenVane'})
$zip=Join-Path $Workspace $(if($DesktopEdition){'TokenVane-7.3.0-Desktop-Windows-x64.zip'}else{'TokenVane-7.3.0-Windows-x64.zip'})
if((Test-Path -LiteralPath $output) -or (Test-Path -LiteralPath $zip)){throw 'Delivery exists. Preserve it and choose a new output name.'}
$binary=Join-Path $repo 'src-tauri\target\x86_64-pc-windows-gnu\release\codex-usage-desktop.exe'
$dll=Get-ChildItem -LiteralPath (Join-Path $Workspace '.tools\cargo\registry\src') -Filter WebView2Loader.dll -Recurse | Where-Object {$_.FullName -match 'webview2-com-sys-[^\\]+\\x64\\'} | Select-Object -First 1
if(!(Test-Path -LiteralPath $binary) -or !$dll){throw 'Build the Windows EXE and provide WebView2Loader.dll first.'}
New-Item -ItemType Directory -Path $output | Out-Null
Copy-Item -LiteralPath $binary -Destination (Join-Path $output 'TokenVane.exe')
Copy-Item -LiteralPath $dll.FullName -Destination $output
Copy-Item -LiteralPath (Join-Path $repo 'LICENSE') -Destination (Join-Path $output 'LICENSE.txt')
Copy-Item -LiteralPath (Join-Path $repo 'docs\tokenvane.md') -Destination (Join-Path $output '使用说明.md')
Copy-Item -LiteralPath (Join-Path $repo 'docs\claude-code.md') -Destination (Join-Path $output 'Claude Code 接入说明.md')
Copy-Item -LiteralPath (Join-Path $repo 'docs\time-views.md') -Destination (Join-Path $output '时间视图说明.md')
$launcher=[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'Start-Servers.ps1')).Replace('Codex Usage Desktop.exe','TokenVane.exe')
[IO.File]::WriteAllText((Join-Path $output 'Start-Servers.ps1'),$launcher,[Text.UTF8Encoding]::new($false))
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'Start-Servers.cmd') -Destination (Join-Path $output '启动 TokenVane.cmd')
foreach($name in @('Configure-SshAgent.ps1','Configure-SshAgent.cmd')){Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination $output}
$api=Join-Path $output 'api-tools'
New-Item -ItemType Directory -Path $api | Out-Null
foreach($name in @('api_usage_proxy.py','remote_usage_collector.py')){Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination $api}
Compress-Archive -LiteralPath (Get-ChildItem -LiteralPath $output).FullName -DestinationPath $zip -CompressionLevel Optimal
Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $output 'TokenVane.exe'),$zip
