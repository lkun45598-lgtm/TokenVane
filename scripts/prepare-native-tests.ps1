param([Parameter(Mandatory=$true)][string]$CargoHome)
$ErrorActionPreference = 'Stop'
# tauri 2.10.3's optional test constructor predates two fields in tauri-utils 2.11.
# Fill only those defaults in this workspace's Cargo cache. Runtime code is unchanged.
$files = @(Get-ChildItem -LiteralPath (Join-Path $CargoHome 'registry\src') -Directory | ForEach-Object {
    $candidate = Join-Path $_.FullName 'tauri-2.10.3\src\test\mod.rs'
    if(Test-Path -LiteralPath $candidate){ $candidate }
})
if($files.Count -ne 1){throw 'Expected exactly one cached tauri 2.10.3 test constructor.'}
$target = $files[0]
$source = [IO.File]::ReadAllText($target)
if($source.Contains('android_tauri_protocol_hostname: Default::default(),')){Write-Output 'Tauri test constructor compatibility defaults already present.'; exit 0}
$needle = '        enable_gtk_app_id: false,'
if(($source.Split($needle).Count - 1) -ne 1){throw 'Unexpected Tauri test constructor; refusing to modify it.'}
$replacement = $needle + "`n        android_tauri_protocol_hostname: Default::default(),`n        app_directories_override: Default::default(),"
[IO.File]::WriteAllText($target,$source.Replace($needle,$replacement),[Text.UTF8Encoding]::new($false))
Write-Output 'Prepared the optional Tauri mock constructor for native tests; production code unchanged.'
