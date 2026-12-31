# Runs the update e2e page in the Word 2016 VM, acting in Word at its named pauses.
param(
  [string]$VmName = 'oldword',
  [string]$Root = 'E:\vm',
  [int]$Port = 3010,
  [int]$TimeoutSeconds = 360
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'credential.ps1')

$plugin = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$repo = (Resolve-Path (Join-Path $PSScriptRoot '../../../..')).Path
$dist = Join-Path $plugin 'dist'
$template = Join-Path $repo '.claude/skills/word-automation/assets/word-template.docx'
$labId = '9e9b0fbe-a432-48ec-b9b0-bb413072c236'
$regPath = 'HKCU:\Software\Microsoft\Office\16.0\WEF\Developer'
foreach ($file in @('e2e/update.html', 'e2e/update.js', 'assets/icon-32.png', 'assets/icon-64.png')) {
  if (-not (Test-Path -LiteralPath (Join-Path $dist $file))) { throw "Missing dist/$file. Run 'bun run build' first." }
}
if (-not (Test-Path -LiteralPath $template)) { throw "Missing template $template" }

$temp = Join-Path ([IO.Path]::GetTempPath()) ('stylistic-update-e2e-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force -Path $temp | Out-Null
$cred = Get-TesterCredential -VmName $VmName -Root $Root
$session = $null
$hadManifest = $false
$previousManifest = ''
$logText = ''
$jobOut = ''
$failed = $false

try {
  Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
  $docx = Join-Path $temp 'update-e2e.docx'
  Copy-Item -LiteralPath $template -Destination $docx -Force
  $zip = [System.IO.Compression.ZipFile]::Open($docx, [System.IO.Compression.ZipArchiveMode]::Update)
  try {
    $entry = $zip.Entries | Where-Object { $_.FullName -eq 'word/webextensions/webextension.xml' } | Select-Object -First 1
    if (-not $entry) { throw 'word-template.docx has no embedded webextension' }
    $reader = New-Object IO.StreamReader($entry.Open())
    try { $xml = $reader.ReadToEnd() } finally { $reader.Dispose() }
    $xml = $xml.Replace('b821964a-4f1e-4939-83c8-0ddba48f3dff', $labId)
    $entry.Delete()
    $newEntry = $zip.CreateEntry('word/webextensions/webextension.xml')
    $writer = New-Object IO.StreamWriter($newEntry.Open(), (New-Object Text.UTF8Encoding($false)))
    try { $writer.Write($xml) } finally { $writer.Dispose() }
    $panes = $zip.Entries | Where-Object { $_.FullName -eq 'word/webextensions/taskpanes.xml' } | Select-Object -First 1
    if ($panes) {
      $reader = New-Object IO.StreamReader($panes.Open())
      try { $paneXml = $reader.ReadToEnd() } finally { $reader.Dispose() }
      $paneXml = $paneXml.Replace('visibility="0"', 'visibility="1"')
      $panes.Delete()
      $newPane = $zip.CreateEntry('word/webextensions/taskpanes.xml')
      $writer = New-Object IO.StreamWriter($newPane.Open(), (New-Object Text.UTF8Encoding($false)))
      try { $writer.Write($paneXml) } finally { $writer.Dispose() }
    }
  } finally { $zip.Dispose() }

  $manifest = @"
<?xml version="1.0" encoding="UTF-8"?>
<OfficeApp xmlns="http://schemas.microsoft.com/office/appforoffice/1.1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="TaskPaneApp">
  <Id>$labId</Id>
  <Version>1.0.0.0</Version>
  <ProviderName>Lab</ProviderName>
  <DefaultLocale>en-US</DefaultLocale>
  <DisplayName DefaultValue="Legacy update e2e"/>
  <Description DefaultValue="Synthetic update check in Word 2016."/>
  <Requirements><Sets DefaultMinVersion="1.1"><Set Name="WordApi" MinVersion="1.1"/></Sets></Requirements>
  <IconUrl DefaultValue="https://localhost:$Port/assets/icon-32.png"/>
  <HighResolutionIconUrl DefaultValue="https://localhost:$Port/assets/icon-64.png"/>
  <SupportUrl DefaultValue="https://localhost:$Port/"/>
  <AppDomains><AppDomain>https://localhost:$Port</AppDomain></AppDomains>
  <Hosts><Host Name="Document"/></Hosts>
  <DefaultSettings><SourceLocation DefaultValue="https://localhost:$Port/update.html"/></DefaultSettings>
  <Permissions>ReadWriteDocument</Permissions>
</OfficeApp>
"@
  $manifestFile = Join-Path $temp 'manifest.xml'
  [IO.File]::WriteAllText($manifestFile, $manifest, (New-Object Text.UTF8Encoding($false)))

  $server = @'
param([int]$Port = 3010)
$ErrorActionPreference = 'Stop'
$base = 'C:\setup\update-e2e'
$site = Join-Path $base 'site'
$signals = Join-Path $base 'signals'
$log = Join-Path $base 'log.txt'
$ready = Join-Path $base 'server.ready'
$stopped = Join-Path $base 'server.stopped'
$listener = $null
$thumb = $null
$sslAdded = $false
try {
  Remove-Item $ready, $stopped, $log -Force -ErrorAction SilentlyContinue
  New-Item -ItemType Directory -Force -Path $signals | Out-Null
  $cert = New-SelfSignedCertificate -DnsName localhost -CertStoreLocation 'Cert:\LocalMachine\My' -FriendlyName 'stylistic-update-e2e' -NotAfter (Get-Date).AddDays(1)
  $thumb = $cert.Thumbprint
  $cer = Join-Path $base 'cert.cer'
  Export-Certificate -Cert $cert -FilePath $cer | Out-Null
  Import-Certificate -FilePath $cer -CertStoreLocation 'Cert:\LocalMachine\Root' | Out-Null
  Remove-Item $cer -Force
  & netsh http add sslcert ipport="0.0.0.0:$Port" certhash=$thumb appid="{e1b0a7e2-4c62-4f25-9a4c-3c2a2e60b7d1}" 2>&1 | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "netsh http add sslcert failed ($LASTEXITCODE)" }
  $sslAdded = $true
  $listener = New-Object System.Net.HttpListener
  $listener.Prefixes.Add("https://+:$Port/")
  $listener.Start()
  Set-Content -LiteralPath $ready -Value "ok $thumb" -Encoding ASCII
  while (-not (Test-Path -LiteralPath (Join-Path $base 'stop'))) {
    $waiting = $listener.GetContextAsync()
    while (-not $waiting.Wait(100)) {
      if (Test-Path -LiteralPath (Join-Path $base 'stop')) { break }
    }
    if (-not $waiting.IsCompleted) { break }
    $context = $waiting.GetAwaiter().GetResult()
    $request = $context.Request
    $response = $context.Response
    try {
      $path = [Uri]::UnescapeDataString($request.Url.AbsolutePath)
      if ($request.HttpMethod -eq 'POST' -and $path -eq '/log') {
        $reader = New-Object IO.StreamReader($request.InputStream, [Text.Encoding]::UTF8)
        $body = $reader.ReadToEnd()
        [IO.File]::AppendAllText($log, $body.TrimEnd("`r", "`n") + "`n", (New-Object Text.UTF8Encoding($false)))
      } elseif ($request.HttpMethod -eq 'GET' -and $path -eq '/signal') {
        $name = $request.QueryString['name']
        $n = $request.QueryString['n']
        if ($name -notmatch '^[a-z0-9-]+$' -or $n -notmatch '^\d+$') {
          $response.StatusCode = 400
        } else {
          $file = Join-Path $signals ("$name-$n.go")
          $body = if (Test-Path -LiteralPath $file) { [IO.File]::ReadAllText($file) } else { 'wait' }
          $bytes = [Text.Encoding]::UTF8.GetBytes($body)
          $response.ContentType = 'text/plain; charset=utf-8'
          $response.ContentLength64 = $bytes.Length
          $response.OutputStream.Write($bytes, 0, $bytes.Length)
        }
      } else {
        if ($path -eq '/') { $path = '/update.html' }
        $rootPath = (Resolve-Path -LiteralPath $site).Path
        $file = Join-Path $site ($path.TrimStart('/') -replace '/', '\')
        if ((Test-Path -LiteralPath $file -PathType Leaf) -and ((Resolve-Path -LiteralPath $file).Path.StartsWith($rootPath, [StringComparison]::OrdinalIgnoreCase))) {
          $ext = [IO.Path]::GetExtension($file).ToLowerInvariant()
          if ($ext -eq '.html') { $response.ContentType = 'text/html; charset=utf-8' }
          elseif ($ext -eq '.js') { $response.ContentType = 'application/javascript; charset=utf-8' }
          elseif ($ext -eq '.png') { $response.ContentType = 'image/png' }
          $bytes = [IO.File]::ReadAllBytes($file)
          $response.ContentLength64 = $bytes.Length
          $response.OutputStream.Write($bytes, 0, $bytes.Length)
        } else { $response.StatusCode = 404 }
      }
      $response.Headers['Cache-Control'] = 'no-store'
      $response.Close()
    } catch {
      try { $response.StatusCode = 500; $response.Close() } catch { }
    }
  }
} catch {
  try { Set-Content -LiteralPath $ready -Value ("error " + $_.Exception.Message) -Encoding UTF8 } catch { }
  throw
} finally {
  if ($listener) { try { $listener.Stop(); $listener.Close() } catch { } }
  if ($sslAdded) { & netsh http delete sslcert ipport="0.0.0.0:$Port" 2>&1 | Out-Null }
  if ($thumb) {
    try { Remove-Item -LiteralPath ("Cert:\LocalMachine\My\" + $thumb) -Force -ErrorAction Stop } catch { }
    try { Remove-Item -LiteralPath ("Cert:\LocalMachine\Root\" + $thumb) -Force -ErrorAction Stop } catch { }
  }
  try { Set-Content -LiteralPath $stopped -Value 'stopped' -Encoding ASCII } catch { }
}
'@
  $serverFile = Join-Path $temp 'server.ps1'
  [IO.File]::WriteAllText($serverFile, $server, (New-Object Text.UTF8Encoding($false)))

  $orchestrator = @'
$ErrorActionPreference = 'Stop'
$base = 'C:\setup\update-e2e'
$docPath = Join-Path $base 'update-e2e.docx'
$log = Join-Path $base 'log.txt'
$signals = Join-Path $base 'signals'
Add-Type -AssemblyName System.Windows.Forms, UIAutomationClient, UIAutomationTypes
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class SignInClick { [DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y); [DllImport("user32.dll")] public static extern void mouse_event(uint f,uint x,uint y,uint d,UIntPtr e);
 public static void At(int x,int y){ SetCursorPos(x,y); System.Threading.Thread.Sleep(150); mouse_event(2,0,0,0,UIntPtr.Zero); mouse_event(4,0,0,0,UIntPtr.Zero); } }
"@
$wordExe = @('C:\Program Files\Microsoft Office\root\Office16\WINWORD.EXE', 'C:\Program Files\Microsoft Office\Office16\WINWORD.EXE') | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $wordExe) { throw 'WINWORD.EXE not found' }
$script:wordPid = 0
$script:lastDialogCheck = [datetime]::MinValue
$A = [System.Windows.Automation.AutomationElement]

function Read-PageLog {
  if (Test-Path -LiteralPath $log) { return [IO.File]::ReadAllText($log, [Text.Encoding]::UTF8) }
  return ''
}

function Close-SignInDialog {
  if (-not $script:wordPid) { return }
  if (((Get-Date) - $script:lastDialogCheck).TotalSeconds -lt 2) { return }
  $script:lastDialogCheck = Get-Date
  $wins = $A::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)
  foreach ($w in $wins) {
    $name = $w.Current.Name
    $isOwn = $w.Current.ProcessId -eq $script:wordPid
    if (-not $isOwn -and $name -notmatch 'Sign in|Activate|Office Account|Microsoft Office|Iniciar|Configurar') { continue }
    if ($isOwn -and $name -match 'update-e2e|Document1|Document2|Word$') { continue }
    $buttons = $w.FindAll([System.Windows.Automation.TreeScope]::Descendants, (New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty, [System.Windows.Automation.ControlType]::Button)))
    foreach ($b in $buttons) {
      if ($b.Current.Name -match '^(Close|Cancel|No, thanks|Not now|Sign in later|Cerrar|Cancelar|Ahora no|Más tarde|No, gracias)$') {
        $invoke = $null
        if ($b.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$invoke)) { $invoke.Invoke(); return }
      }
    }
    if ($name -match 'Sign in|Activate|Office Account|Microsoft Office|Iniciar|Configurar') {
      $window = $null
      if ($w.TryGetCurrentPattern([System.Windows.Automation.WindowPattern]::Pattern, [ref]$window)) { $window.Close(); return }
    }
  }
}

function Wait-Match {
  param([string]$Pattern, [int]$Timeout = 120)
  $deadline = (Get-Date).AddSeconds($Timeout)
  while ((Get-Date) -lt $deadline) {
    Close-SignInDialog
    $text = Read-PageLog
    if ([regex]::IsMatch($text, '(?m)^FATAL ')) {
      throw ('page reported ' + [regex]::Match($text, '(?m)^FATAL .*$').Value)
    }
    $match = [regex]::Match($text, $Pattern)
    if ($match.Success) { return $match }
    Start-Sleep -Milliseconds 300
  }
  throw "Timeout waiting for $Pattern"
}

function Get-Doc {
  $doc = [Runtime.InteropServices.Marshal]::BindToMoniker($docPath)
  if ($doc.FullName -ne $docPath) { throw "Bound another document: $($doc.FullName)" }
  return $doc
}

function Start-Word {
  $process = Start-Process -FilePath $wordExe -ArgumentList '/x', "`"$docPath`"" -PassThru
  $script:wordPid = $process.Id
  $script:lastDialogCheck = [datetime]::MinValue
  $deadline = (Get-Date).AddSeconds(45)
  while ((Get-Date) -lt $deadline) {
    $live = Get-Process -Id $script:wordPid -ErrorAction SilentlyContinue
    if (-not $live) { throw 'Word exited during startup' }
    if ($live.MainWindowHandle -ne 0) { break }
    Start-Sleep -Milliseconds 300
  }
  Start-Sleep -Milliseconds 2000
  [SignInClick]::At(989, 78)
  Start-Sleep -Milliseconds 800
  for ($i = 0; $i -lt 8; $i++) { Close-SignInDialog; Start-Sleep -Milliseconds 400 }
}

function Close-Word {
  if (-not $script:wordPid) { return }
  $owned = $script:wordPid
  try {
    $doc = Get-Doc
    $app = $doc.Application
    $doc.Close(0)
    $app.Quit(0)
  } catch { }
  $deadline = (Get-Date).AddSeconds(15)
  while ((Get-Date) -lt $deadline -and (Get-Process -Id $owned -ErrorAction SilentlyContinue)) { Start-Sleep -Milliseconds 300 }
  if (Get-Process -Id $owned -ErrorAction SilentlyContinue) { Stop-Process -Id $owned -Force -ErrorAction SilentlyContinue }
  $script:wordPid = 0
  Get-ChildItem -LiteralPath $base -Filter '~$*' -Force -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue
}

function Signal {
  param([string]$Name, [int]$N, [string]$Text)
  Set-Content -LiteralPath (Join-Path $signals "$Name-$N.go") -Value $Text -Encoding ASCII
}

try {
  Start-Word
  $undo = Wait-Match '(?m)^READY undo 1 tag=(\S+) previous="([^"]*)" current="([^"]*)"$' 240
  $doc = Get-Doc
  $app = $doc.Application
  $app.Activate()
  $doc.Activate()
  Start-Sleep -Milliseconds 400
  [System.Windows.Forms.SendKeys]::SendWait('^z')
  Start-Sleep -Milliseconds 900
  Signal 'undo' 1 'go 1'
  Write-Output 'UNDO sent=1'
  $null = Wait-Match '(?m)^(PASS undo .*|FAIL undo .*)$' 90

  $null = Wait-Match '(?m)^READY save 1 .*$' 90
  $doc = Get-Doc
  $doc.Save()
  Close-Word
  Start-Word
  $null = Wait-Match '(?m)^(PASS save .*|FAIL save .*)$' 120
  $null = Wait-Match '(?m)^DONE update-e2e$' 30
  Write-Output 'ORCHESTRATOR DONE'
} catch {
  Write-Output ("ORCHESTRATOR ERROR: " + $_.Exception.Message)
} finally {
  Close-Word
}
'@
  $orchestratorFile = Join-Path $temp 'orchestrator.ps1'
  [IO.File]::WriteAllText($orchestratorFile, $orchestrator, (New-Object Text.UTF8Encoding($false)))

  $session = New-PSSession -VMName $VmName -Credential $cred
  Invoke-Command -Session $session {
    Remove-Item 'C:\setup\update-e2e' -Recurse -Force -ErrorAction SilentlyContinue
    New-Item -ItemType Directory -Force -Path 'C:\setup\update-e2e\site\assets', 'C:\setup\update-e2e\signals' | Out-Null
  }
  Copy-Item -LiteralPath (Join-Path $dist 'e2e/update.html') -Destination 'C:\setup\update-e2e\site\update.html' -ToSession $session -Force
  Copy-Item -LiteralPath (Join-Path $dist 'e2e/update.js') -Destination 'C:\setup\update-e2e\site\update.js' -ToSession $session -Force
  Copy-Item -LiteralPath (Join-Path $dist 'assets/icon-32.png') -Destination 'C:\setup\update-e2e\site\assets\icon-32.png' -ToSession $session -Force
  Copy-Item -LiteralPath (Join-Path $dist 'assets/icon-64.png') -Destination 'C:\setup\update-e2e\site\assets\icon-64.png' -ToSession $session -Force
  Copy-Item -LiteralPath $docx -Destination 'C:\setup\update-e2e\update-e2e.docx' -ToSession $session -Force
  Copy-Item -LiteralPath $manifestFile -Destination 'C:\setup\update-e2e\manifest.xml' -ToSession $session -Force
  Copy-Item -LiteralPath $serverFile -Destination 'C:\setup\update-e2e\server.ps1' -ToSession $session -Force
  Copy-Item -LiteralPath $orchestratorFile -Destination 'C:\setup\update-e2e\orchestrator.ps1' -ToSession $session -Force

  $existing = Invoke-Command -Session $session -ArgumentList $regPath, $labId {
    param($path, $id)
    if (-not (Test-Path $path)) { New-Item -Path $path -Force | Out-Null }
    $prop = Get-ItemProperty -Path $path -Name $id -ErrorAction SilentlyContinue
    if ($prop) { return $prop.$id }
    return $null
  }
  if ($null -ne $existing) { $hadManifest = $true; $previousManifest = [string]$existing }
  Invoke-Command -Session $session -ArgumentList $regPath, $labId {
    param($path, $id)
    Set-ItemProperty -Path $path -Name $id -Value 'C:\setup\update-e2e\manifest.xml'
  }

  Invoke-Command -Session $session -ArgumentList $Port {
    param($serverPort)
    Set-Content -LiteralPath 'C:\setup\update-e2e\server.vbs' -Value ('CreateObject("WScript.Shell").Run "powershell -NoProfile -ExecutionPolicy Bypass -File C:\setup\update-e2e\server.ps1 -Port ' + $serverPort + '", 0, False') -Encoding ASCII
    schtasks /delete /f /tn update-e2e-server 2>&1 | Out-Null
    schtasks /create /f /tn update-e2e-server /tr 'wscript C:\setup\update-e2e\server.vbs' /sc once /st 00:00 /ru tester /it /rl highest 2>&1 | Out-Null
    schtasks /run /tn update-e2e-server 2>&1 | Out-Null
  }
  $readyDeadline = (Get-Date).AddSeconds(60)
  $readyText = ''
  while ((Get-Date) -lt $readyDeadline) {
    $readyText = Invoke-Command -Session $session {
      if (Test-Path -LiteralPath 'C:\setup\update-e2e\server.ready') { Get-Content -LiteralPath 'C:\setup\update-e2e\server.ready' -Raw }
    }
    if ($readyText -match '^ok ') { break }
    if ($readyText -match '^error ') { throw "HTTPS server failed: $readyText" }
    Start-Sleep -Milliseconds 500
  }
  if ($readyText -notmatch '^ok ') { throw 'HTTPS server did not become ready.' }

  Invoke-Command -Session $session -ArgumentList $TimeoutSeconds {
    param($seconds)
    Remove-Item 'C:\setup\update-e2e\job.out', 'C:\setup\update-e2e\job.done' -ErrorAction SilentlyContinue
    Set-Content -LiteralPath 'C:\setup\update-e2e\run.cmd' -Value "powershell -NoProfile -ExecutionPolicy Bypass -File C:\setup\update-e2e\orchestrator.ps1 > C:\setup\update-e2e\job.out 2>&1`r`necho done > C:\setup\update-e2e\job.done" -Encoding ASCII
    Set-Content -LiteralPath 'C:\setup\update-e2e\run.vbs' -Value 'CreateObject("WScript.Shell").Run "cmd /c C:\setup\update-e2e\run.cmd", 0, True' -Encoding ASCII
    schtasks /delete /f /tn update-e2e-job 2>&1 | Out-Null
    schtasks /create /f /tn update-e2e-job /tr 'wscript C:\setup\update-e2e\run.vbs' /sc once /st 00:00 /ru tester /it /rl highest 2>&1 | Out-Null
    schtasks /run /tn update-e2e-job 2>&1 | Out-Null
  }
  $jobDeadline = (Get-Date).AddSeconds($TimeoutSeconds)
  $done = $false
  while ((Get-Date) -lt $jobDeadline) {
    $done = Invoke-Command -Session $session { Test-Path -LiteralPath 'C:\setup\update-e2e\job.done' }
    if ($done) { break }
    Start-Sleep -Milliseconds 700
  }
  if (-not $done) { $jobOut = 'ORCHESTRATOR TIMEOUT' } else {
    $jobOut = Invoke-Command -Session $session { if (Test-Path -LiteralPath 'C:\setup\update-e2e\job.out') { [IO.File]::ReadAllText('C:\setup\update-e2e\job.out') } else { '' } }
  }
  $logText = Invoke-Command -Session $session { if (Test-Path -LiteralPath 'C:\setup\update-e2e\log.txt') { [IO.File]::ReadAllText('C:\setup\update-e2e\log.txt') } else { '' } }
  try {
    New-Item -ItemType Directory -Force -Path $Root | Out-Null
    [IO.File]::WriteAllText((Join-Path $Root 'update-e2e.log'), $logText, (New-Object Text.UTF8Encoding($false)))
  } catch { }
} catch {
  $failed = $true
  Write-Output ("FAIL script " + $_.Exception.Message)
} finally {
  if ($session) {
    try {
      Invoke-Command -Session $session {
        $base = 'C:\setup\update-e2e'
        if (Test-Path -LiteralPath $base) {
          Set-Content -LiteralPath (Join-Path $base 'stop') -Value 'stop' -Encoding ASCII
          $deadline = (Get-Date).AddSeconds(15)
          while ((Get-Date) -lt $deadline -and -not (Test-Path -LiteralPath (Join-Path $base 'server.stopped'))) { Start-Sleep -Milliseconds 300 }
        }
      } -ErrorAction SilentlyContinue
    } catch { }
    try {
      Invoke-Command -Session $session -ArgumentList $regPath, $labId, $hadManifest, $previousManifest {
        param($path, $id, $had, $previous)
        if (Test-Path $path) {
          if ($had) { Set-ItemProperty -Path $path -Name $id -Value $previous }
          else { Remove-ItemProperty -Path $path -Name $id -ErrorAction SilentlyContinue }
        }
        schtasks /end /tn update-e2e-job 2>&1 | Out-Null
        schtasks /delete /f /tn update-e2e-job 2>&1 | Out-Null
        schtasks /end /tn update-e2e-server 2>&1 | Out-Null
        schtasks /delete /f /tn update-e2e-server 2>&1 | Out-Null
        Remove-Item 'C:\setup\update-e2e' -Recurse -Force -ErrorAction SilentlyContinue
      } -ErrorAction SilentlyContinue
    } catch { }
    Remove-PSSession -Session $session -ErrorAction SilentlyContinue
  }
  Remove-Item -LiteralPath $temp -Recurse -Force -ErrorAction SilentlyContinue
}

$lines = if ($logText) { $logText -split "`r?`n" } else { @() }
$results = @($lines | Where-Object { $_ -match '^(PASS|FAIL) ' })
if ($results.Count -eq 0) {
  $failed = $true
  Write-Output 'FAIL update-e2e no PASS or FAIL lines collected'
} else {
  foreach ($line in $results) { Write-Output $line }
}
if (@($lines | Where-Object { $_ -match '^FAIL ' }).Count -gt 0) { $failed = $true }
if (@($lines | Where-Object { $_ -eq 'DONE update-e2e' }).Count -eq 0) { $failed = $true }
if ($jobOut -match 'ORCHESTRATOR ERROR|ORCHESTRATOR TIMEOUT') {
  $failed = $true
  Write-Output ('FAIL script ' + (($jobOut -split "`r?`n" | Where-Object { $_ -match 'ORCHESTRATOR ERROR|ORCHESTRATOR TIMEOUT' }) -join ' | '))
}
if ($failed) { exit 1 }
