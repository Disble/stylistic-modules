param([switch]$KeepManifest)
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\..'))
$work = Join-Path $root 'dist\e2e\word'
$runDir = Join-Path $work 'run'
$logs = Join-Path $work 'logs'
$labId = '9e9b0fbe-a432-48ec-b9b0-bb413072c236'
$regPath = 'HKCU:\Software\Microsoft\Office\16.0\WEF\Developer'
$doc = Join-Path $runDir 'category-filters-check.docx'
$pidFile = Join-Path $logs 'word.pid'
$log = Join-Path $logs 'button-stop.log'
. (Join-Path $PSScriptRoot 'word-button-common.ps1')
$owned = 0
if (Test-Path -LiteralPath $pidFile) { $owned = [int](Get-Content -LiteralPath $pidFile -Raw).Trim() }
Write-Output "owned Word pid=$owned"
if ($owned) { Stop-OwnedLabWord -OwnedPid $owned -DocPath $doc -RunDir $runDir -LogPath $log }
Remove-Item -LiteralPath $pidFile -ErrorAction SilentlyContinue
if (-not $KeepManifest) {
  Remove-ItemProperty -Path $regPath -Name $labId -ErrorAction SilentlyContinue
  $after = Get-ItemProperty -Path $regPath -Name $labId -ErrorAction SilentlyContinue
  Write-Output "lab manifest registered after cleanup: $([bool]$after)"
}
Write-Output "WINWORD pids now: $((@(Get-Process WINWORD -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })) -join ',')"
