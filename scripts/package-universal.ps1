param([string]$Workspace = (Split-Path (Split-Path $PSScriptRoot -Parent) -Parent),[switch]$ClaudeEdition,[switch]$AutoSyncEdition)
$ErrorActionPreference='Stop'
if($AutoSyncEdition){$ClaudeEdition=$true}
$repo=Split-Path $PSScriptRoot -Parent
$output=Join-Path $Workspace $(if($AutoSyncEdition){'Codex Usage Desktop 自动同步版'}elseif($ClaudeEdition){'Codex Usage Desktop 通用接入版 Claude Code'}else{'Codex Usage Desktop 通用接入版'})
$zip=Join-Path $Workspace $(if($AutoSyncEdition){'Codex-Usage-Desktop-7.3.0-AutoSync-Windows-x64.zip'}elseif($ClaudeEdition){'Codex-Usage-Desktop-7.3.0-Universal-ClaudeCode-Windows-x64.zip'}else{'Codex-Usage-Desktop-7.3.0-Universal-Windows-x64.zip'})
if((Test-Path -LiteralPath $output) -or (Test-Path -LiteralPath $zip)){throw 'Delivery exists. Preserve it and choose a new output name.'}
$binary=Join-Path $repo 'src-tauri\target\x86_64-pc-windows-gnu\release\codex-usage-desktop.exe'
$dll=Get-ChildItem -LiteralPath (Join-Path $Workspace '.tools\cargo\registry\src') -Filter WebView2Loader.dll -Recurse | Where-Object {$_.FullName -match 'webview2-com-sys-[^\\]+\\x64\\'} | Select-Object -First 1
if(!(Test-Path -LiteralPath $binary) -or !$dll){throw 'Build the Windows EXE and provide WebView2Loader.dll first.'}
New-Item -ItemType Directory -Path $output | Out-Null
Copy-Item -LiteralPath $binary -Destination (Join-Path $output 'Codex Usage Desktop.exe')
Copy-Item -LiteralPath $dll.FullName -Destination $output
Copy-Item -LiteralPath (Join-Path $repo 'LICENSE') -Destination (Join-Path $output 'LICENSE.txt')
Copy-Item -LiteralPath (Join-Path $repo 'docs\getting-started.md') -Destination (Join-Path $output '使用说明.md')
Copy-Item -LiteralPath (Join-Path $repo 'docs\time-views.md') -Destination (Join-Path $output '时间视图说明.md')
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'Start-Servers.ps1') -Destination $output
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'Start-Servers.cmd') -Destination (Join-Path $output '启动用量统计.cmd')
if($ClaudeEdition){Copy-Item -LiteralPath (Join-Path $repo 'docs\claude-code.md') -Destination (Join-Path $output 'Claude Code 接入说明.md')}
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'Configure-SshAgent.ps1') -Destination $output
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'Configure-SshAgent.cmd') -Destination (Join-Path $output '配置服务器自动同步.cmd')
$api=Join-Path $output 'api-tools'
New-Item -ItemType Directory -Path $api | Out-Null
foreach($name in @('api_usage_proxy.py','remote_usage_collector.py')){Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination $api}
Compress-Archive -LiteralPath (Get-ChildItem -LiteralPath $output).FullName -DestinationPath $zip -CompressionLevel Optimal
Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $output 'Codex Usage Desktop.exe'),$zip
