param([switch]$ServiceOnly)
$ErrorActionPreference='Stop'
if($ServiceOnly){
    Set-Service -Name ssh-agent -StartupType Automatic
    Start-Service -Name ssh-agent
    exit 0
}
try{
    $native=Join-Path $env:WINDIR 'System32\OpenSSH'
    $add=Join-Path $native 'ssh-add.exe'
    $ssh=Join-Path $native 'ssh.exe'
    if(!(Test-Path -LiteralPath $add)){throw 'Windows OpenSSH Client is required. Install it in Windows Optional Features.'}
    $service=Get-Service -Name ssh-agent
    if($service.Status -ne 'Running' -or $service.StartType -ne 'Automatic'){
        Write-Host 'Windows needs administrator approval once to enable its SSH key agent.'
        $arguments='-NoProfile -ExecutionPolicy Bypass -File "'+$PSCommandPath+'" -ServiceOnly'
        $serviceProcess=Start-Process -FilePath 'powershell.exe' -ArgumentList $arguments -Verb RunAs -WindowStyle Hidden -Wait -PassThru
        if($serviceProcess.ExitCode -ne 0){throw 'SSH agent service setup did not complete.'}
    }
    $root=Join-Path $env:APPDATA 'com.ccusage.codex.desktop\remote-usage-v1'
    $sourcePath=Join-Path $root 'sources.json'
    if(!(Test-Path -LiteralPath $sourcePath)){throw 'Add your server connections in the app first.'}
    $sources=@(Get-Content -LiteralPath $sourcePath -Raw | ConvertFrom-Json)
    $keys=@($sources | ForEach-Object {$_.identityFile} | Where-Object {$_} | Select-Object -Unique)
    if(!$keys.Count){$candidate=Join-Path $env:USERPROFILE '.ssh\id_ed25519';if(Test-Path -LiteralPath $candidate){$keys=@($candidate)}}
    if(!$keys.Count){throw 'Set the private key path in the app connection settings first.'}
    Remove-Item Env:SSH_AUTH_SOCK -ErrorAction SilentlyContinue
    Write-Host 'Unlock each private key below. Windows SSH Agent stores it securely for this Windows user.'
    Write-Host 'The passphrase is not saved by this script. The original key file is unchanged.'
    foreach($key in $keys){
        if(!(Test-Path -LiteralPath $key)){throw ('Private key file not found: '+$key)}
        & $add $key
        if($LASTEXITCODE -ne 0){throw 'The key could not be loaded. Please run setup again.'}
    }
    New-Item -ItemType Directory -Path $root -Force | Out-Null
    $transportPath=Join-Path $root 'transport.json'
    if(Test-Path -LiteralPath $transportPath){Copy-Item -LiteralPath $transportPath -Destination ($transportPath+'.before-agent-'+(Get-Date -Format 'yyyyMMddTHHmmssfff')+'.bak')}
    $tempPath=$transportPath+'.'+[guid]::NewGuid().ToString('N')+'.tmp'
    [IO.File]::WriteAllText($tempPath,(@{program=$ssh;socket=$null}|ConvertTo-Json -Compress),[Text.UTF8Encoding]::new($false))
    Move-Item -LiteralPath $tempPath -Destination $transportPath -Force
    $settings=Join-Path (Split-Path $root -Parent) 'remote-auto-sync-v1.json'
    $temp=$settings+'.'+[guid]::NewGuid().ToString('N')+'.tmp'
    [IO.File]::WriteAllText($temp,'{"enabled":true,"intervalMinutes":5}',[Text.UTF8Encoding]::new($false))
    Move-Item -LiteralPath $temp -Destination $settings -Force
    Write-Host 'Setup complete. Return to the app. Servers will synchronize automatically while the app runs.'
}catch{Write-Host $_.Exception.Message -ForegroundColor Red}
[void](Read-Host 'Press Enter to close this window')
