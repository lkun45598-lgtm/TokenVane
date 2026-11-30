param([string]$IdentityFile = (Join-Path $env:USERPROFILE '.ssh\id_ed25519'))
$ErrorActionPreference = 'Stop'
$app = Join-Path $PSScriptRoot 'Codex Usage Desktop.exe'
if (!(Test-Path -LiteralPath $app)) { throw 'Keep this launcher next to Codex Usage Desktop.exe.' }
$cacheRoot = Join-Path $env:APPDATA 'com.ccusage.codex.desktop\remote-usage-v1'
New-Item -ItemType Directory -Path $cacheRoot -Force | Out-Null
$sourcePath=Join-Path $cacheRoot 'sources.json'
if(!(Test-Path -LiteralPath $sourcePath)) { Start-Process -FilePath $app -WindowStyle Hidden; exit 0 }
$savedSources=@(Get-Content -LiteralPath $sourcePath -Raw | ConvertFrom-Json)
if(!$savedSources.Count) { Start-Process -FilePath $app -WindowStyle Hidden; exit 0 }
$configuredKeys=@($savedSources | ForEach-Object { $_.identityFile } | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -Unique)
if($configuredKeys.Count) { $IdentityFile=$configuredKeys[0] }
$transportPath = Join-Path $cacheRoot 'transport.json'
$transport = $null
if (Test-Path -LiteralPath $transportPath) {
    try { $transport = Get-Content -LiteralPath $transportPath -Raw | ConvertFrom-Json } catch { }
}
$nativeAdd = Join-Path $env:WINDIR 'System32\OpenSSH\ssh-add.exe'
if (Test-Path -LiteralPath $nativeAdd) {
    & $nativeAdd -l *> $null
    if ($LASTEXITCODE -eq 0) {
        $transport = @{ program = (Join-Path $env:WINDIR 'System32\OpenSSH\ssh.exe'); socket = $null }
        Remove-Item Env:SSH_AUTH_SOCK -ErrorAction SilentlyContinue
    }
}
if (!$transport -or $transport.socket) {
    $git = Get-Command git.exe -ErrorAction SilentlyContinue
    $candidates = @((Join-Path $env:ProgramFiles 'Git\usr\bin'),(Join-Path $env:LOCALAPPDATA 'Programs\Git\usr\bin'))
    if ($git) { $candidates = @((Join-Path (Split-Path (Split-Path $git.Source -Parent) -Parent) 'usr\bin')) + $candidates }
    $bin = $candidates | Where-Object { Test-Path -LiteralPath (Join-Path $_ 'ssh-agent.exe') } | Select-Object -First 1
    if (!$bin) { throw 'Install Git for Windows, or enable Windows ssh-agent and load the SSH key.' }
    $env:PATH = "$bin;$env:PATH"
    $add = Join-Path $bin 'ssh-add.exe'
    $agent = Join-Path $bin 'ssh-agent.exe'
    $env:SSH_AUTH_SOCK = if ($transport) { $transport.socket } else { $null }
    & $add -l *> $null
    if ($LASTEXITCODE -eq 2) {
        $agentInfo = & $agent -s -t 7200
        if ($LASTEXITCODE -ne 0) { throw 'Could not start the temporary SSH agent.' }
        $socket = [regex]::Match(($agentInfo -join "`n"), 'SSH_AUTH_SOCK=([^;]+);').Groups[1].Value
        if (!$socket) { throw 'SSH agent did not return a socket.' }
        $env:SSH_AUTH_SOCK = $socket
    }
    & $add -l *> $null
    if ($LASTEXITCODE -ne 0) {
        Write-Host 'Unlock your SSH key below. The passphrase is not saved. Key lifetime: 2 hours.'
        & $add -t 7200 $IdentityFile
        if ($LASTEXITCODE -ne 0) { throw 'SSH key was not unlocked.' }
    }
    $transport = @{ program = (Join-Path $bin 'ssh.exe'); socket = $env:SSH_AUTH_SOCK }
}
$env:CODEX_USAGE_SSH_PROGRAM = $transport.program
[IO.File]::WriteAllText($transportPath, ($transport | ConvertTo-Json -Compress), [Text.UTF8Encoding]::new($false))
Start-Process -FilePath $app -WindowStyle Hidden
Write-Host 'Application started. Open Data sources in the sidebar. You may close this terminal.'
