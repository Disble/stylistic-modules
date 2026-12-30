# Runs the synthetic Word update probe in the real installed Word.
# Safety: synthetic documents in a temp folder only; own Word process (/x);
# lab manifest registered only during the run and removed after; no hub ports.
param([int]$Port = 3010, [int]$WaitSeconds = 90, [switch]$Keep)
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '../../../..')).Path
$plugin = Join-Path $repo 'plugins/word'
$assets = $PSScriptRoot
$template = Join-Path $assets 'word-template.docx'
$labId = '9e9b0fbe-a432-48ec-b9b0-bb413072c236'
$wordExe = 'C:\Program Files\Microsoft Office\root\Office16\WINWORD.EXE'
$runId = [guid]::NewGuid().ToString('N').Substring(0,8)
$runDir = Join-Path $env:TEMP ("word-update-probe-" + $runId)
New-Item -ItemType Directory -Force -Path $runDir | Out-Null
. (Join-Path $assets 'WordCopyLab.ps1')
$regPath = 'HKCU:\Software\Microsoft\Office\16.0\WEF\Developer'
$script:serverPid = 0
$script:wordPid = 0
$script:currentDoc = ''
$script:hadManifest = $false
$script:previousManifest = ''

function Stop-OwnedWord([string]$DocPath) {
  if (-not $script:wordPid) { return }
  $pidToStop = $script:wordPid
  if (Get-Process -Id $pidToStop -ErrorAction SilentlyContinue) {
    try {
      $doc = [Runtime.InteropServices.Marshal]::BindToMoniker($DocPath)
      if ($doc.FullName -eq $DocPath) {
        $app = $doc.Application
        $doc.Close(0)
        $app.Quit(0)
        Start-Sleep -Milliseconds 700
      }
    } catch { }
    $deadline = (Get-Date).AddSeconds(30)
    while ((Get-Date) -lt $deadline -and (Get-Process -Id $pidToStop -ErrorAction SilentlyContinue)) { Start-Sleep -Milliseconds 500 }
    if (Get-Process -Id $pidToStop -ErrorAction SilentlyContinue) {
      Stop-Process -Id $pidToStop -Force -ErrorAction SilentlyContinue
      $forceDeadline = (Get-Date).AddSeconds(15)
      while ((Get-Date) -lt $forceDeadline -and (Get-Process -Id $pidToStop -ErrorAction SilentlyContinue)) { Start-Sleep -Milliseconds 300 }
    }
  }
  $script:wordPid = 0
  for ($i = 0; $i -lt 8; $i++) {
    $locks = @(Get-ChildItem -LiteralPath $runDir -Filter '~$*' -Force -ErrorAction SilentlyContinue)
    if ($locks.Count -eq 0) { break }
    foreach ($lock in $locks) { try { Remove-Item -LiteralPath $lock.FullName -Force -ErrorAction Stop } catch { Start-Sleep -Milliseconds 700 } }
  }
  if (-not (Get-Process -Id $pidToStop -ErrorAction SilentlyContinue)) { "owned Word pid=$pidToStop gone" } else { throw "owned Word pid=$pidToStop did not stop" }
}

function Start-ProbeServer {
  $env:LAB_DIR = $runDir
  $env:PROBE_PORT = "$Port"
  $webpack = Join-Path $plugin 'node_modules/webpack/bin/webpack.js'
  $config = Join-Path $assets 'webpack.probe.config.js'
  $log = Join-Path $runDir 'devserver.log'
  $err = Join-Path $runDir 'devserver.err.log'
  $proc = Start-Process -FilePath 'node' -ArgumentList @($webpack, 'serve', '--mode', 'development', '--config', $config) `
    -WorkingDirectory $plugin -RedirectStandardOutput $log -RedirectStandardError $err -PassThru -WindowStyle Hidden
  $script:serverPid = $proc.Id
  $deadline = (Get-Date).AddSeconds(60)
  while ((Get-Date) -lt $deadline) {
    if ($proc.HasExited) { break }
    if (Test-Path $log) {
      $text = (Get-Content $log -Raw -ErrorAction SilentlyContinue) -replace "\x1B\[[0-9;]*[a-zA-Z]", ''
      if ($text -match 'compiled successfully') { return $proc.Id }
      if ($text -match 'compiled with' -or $text -match 'ERROR|Error:') { break }
    }
    Start-Sleep -Milliseconds 500
  }
  throw "dev server did not start: $(Get-Content $log -Raw -ErrorAction SilentlyContinue) $(Get-Content $err -Raw -ErrorAction SilentlyContinue)"
}

function Stop-ProbeServer {
  if ($script:serverPid) {
    if (Get-Process -Id $script:serverPid -ErrorAction SilentlyContinue) {
      & taskkill.exe /PID $script:serverPid /T /F | Out-Null
      Start-Sleep -Milliseconds 500
    }
    $script:serverPid = 0
  }
}

function Register-LabManifest {
  $manifest = Join-Path $assets 'manifest.lab.xml'
  if (-not (Test-Path $regPath)) { New-Item -Path $regPath -Force | Out-Null }
  $existing = Get-ItemProperty -Path $regPath -Name $labId -ErrorAction SilentlyContinue
  if ($existing) { $script:hadManifest = $true; $script:previousManifest = $existing.$labId }
  Set-ItemProperty -Path $regPath -Name $labId -Value $manifest
}

function Unregister-LabManifest {
  if ($script:hadManifest) { Set-ItemProperty -Path $regPath -Name $labId -Value $script:previousManifest }
  else { Remove-ItemProperty -Path $regPath -Name $labId -ErrorAction SilentlyContinue }
}

function New-ProbeDoc([string]$Suffix) {
  $path = Join-Path $runDir ("probe-$runId-$Suffix.docx")
  Copy-Item -LiteralPath $template -Destination $path -Force
  & uv run python -I (Join-Path $assets 'embed-lab-pane.py') $path $labId | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "embed failed" }
  return $path
}

function Invoke-Phase([string]$Action, [string]$DocPath) {
  $script:currentDoc = $DocPath
  $logFile = Join-Path $runDir "logs/$Action.log"
  if (Test-Path $logFile) { Remove-Item -LiteralPath $logFile -Force }
  $autorun = Join-Path $runDir 'autorun.json'
  $json = @{ action = $Action; docIncludes = [IO.Path]::GetFileName($DocPath) } | ConvertTo-Json
  [IO.File]::WriteAllText($autorun, $json, (New-Object System.Text.UTF8Encoding($false)))
  $proc = Start-Process -FilePath $wordExe -ArgumentList '/x', "`"$DocPath`"" -PassThru
  $script:wordPid = $proc.Id
  $deadline = (Get-Date).AddSeconds($WaitSeconds)
  while ((Get-Date) -lt $deadline -and -not (Test-Path $logFile)) {
    if ($proc.HasExited) { break }
    $live = Get-Process -Id $script:wordPid -ErrorAction SilentlyContinue
    if ($live -and $live.MainWindowTitle -eq 'WebView Stop On Load') {
      [WordCopyLabWin32]::PostMessage($live.MainWindowHandle, 0x111, [IntPtr]1, [IntPtr]0) | Out-Null
    }
    Start-Sleep -Milliseconds 500
  }
  if (-not (Test-Path $logFile)) {
    $req = Join-Path $runDir 'requests.log'
    $live = Get-Process -Id $script:wordPid -ErrorAction SilentlyContinue
    throw "Phase $Action produced no log. window=$(if ($live) { $live.MainWindowTitle } else { 'exited' }) requests=$(Get-Content $req -Raw -ErrorAction SilentlyContinue)"
  }
  Start-Sleep -Milliseconds 500
  $text = Get-Content $logFile -Raw
  Write-Output "----- $Action -----"
  Write-Output $text
  Stop-OwnedWord $DocPath | Write-Output
  if ($text -notmatch "ACTION $Action PASS") { throw "Phase $Action failed" }
}

function Get-DocumentXml([string]$DocPath, [string]$OutPath) {
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $zip = [IO.Compression.ZipFile]::OpenRead($DocPath)
  try {
    $entry = $zip.Entries | Where-Object { $_.FullName -eq 'word/document.xml' }
    $reader = New-Object IO.StreamReader($entry.Open())
    try { [IO.File]::WriteAllText($OutPath, $reader.ReadToEnd()) } finally { $reader.Dispose() }
  } finally { $zip.Dispose() }
}

function Compare-XmlFiles([string]$Left, [string]$Right, [string]$Label) {
  $a = Get-Content -LiteralPath $Left -Raw
  $b = Get-Content -LiteralPath $Right -Raw
  if ($a -ceq $b) { Write-Output "XML ${Label}: identical ($($a.Length) chars)"; return }
  Write-Output "XML ${Label}: DIFF (lengths $($a.Length) vs $($b.Length))"
}

try {
  $existingWord = @(Get-Process WINWORD -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })
  Write-Output "baseline WINWORD pids: $($existingWord -join ',')"
  Register-LabManifest
  $serverId = Start-ProbeServer
  Write-Output "dev server pid=$serverId port=$Port"

  $docx = New-ProbeDoc 'main'
  Invoke-Phase 'prepare' $docx
  $baselineDocx = Join-Path $runDir 'baseline.docx'
  Copy-Item -LiteralPath $docx -Destination $baselineDocx -Force
  Invoke-Phase 'update-restore' $docx
  $updatedDocx = Join-Path $runDir 'updated-restored.docx'
  Copy-Item -LiteralPath $docx -Destination $updatedDocx -Force
  Invoke-Phase 'verify' $docx
  $reopenedDocx = Join-Path $runDir 'reopened.docx'
  Copy-Item -LiteralPath $docx -Destination $reopenedDocx -Force

  $acceptanceDoc = New-ProbeDoc 'acceptance'
  Invoke-Phase 'acceptance' $acceptanceDoc

  $baseXml = Join-Path $runDir 'baseline.xml'
  $updXml = Join-Path $runDir 'updated.xml'
  $reoXml = Join-Path $runDir 'reopened.xml'
  Get-DocumentXml $baselineDocx $baseXml
  Get-DocumentXml $updatedDocx $updXml
  Get-DocumentXml $reopenedDocx $reoXml
  Compare-XmlFiles $baseXml $updXml 'baseline-vs-updated-restored'
  Compare-XmlFiles $updXml $reoXml 'updated-restored-vs-reopened'
  Write-Output "EVIDENCE dir=$runDir"
} finally {
  $current = if ($script:currentDoc) { $script:currentDoc } else { '' }
  if ($current) { Stop-OwnedWord $current | Write-Output }
  Stop-ProbeServer
  Unregister-LabManifest
  $regAfter = Get-ItemProperty -Path $regPath -Name $labId -ErrorAction SilentlyContinue
  Write-Output "lab manifest registered after run: $([bool]$regAfter)"
  $left = @(Get-Process WINWORD -ErrorAction SilentlyContinue | Where-Object { $existingWord -notcontains $_.Id } | ForEach-Object { $_.Id })
  Write-Output "new WINWORD pids left: $($left -join ',')"
  if ($script:serverPid) { Write-Output "dev server still running: $($script:serverPid)" }
  Remove-Item Env:LAB_DIR -ErrorAction SilentlyContinue
  Remove-Item Env:PROBE_PORT -ErrorAction SilentlyContinue
  if (-not $Keep) { Remove-Item -LiteralPath $runDir -Recurse -Force -ErrorAction SilentlyContinue }
}
