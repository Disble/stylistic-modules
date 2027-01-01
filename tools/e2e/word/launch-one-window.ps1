param([int]$CdpPort = 9417, [int]$WaitSeconds = 60, [int]$RaceSeconds = 60)
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\..'))
$work = Join-Path $root 'dist\e2e\word'
$buttonDir = $PSScriptRoot
$runDir = Join-Path $work 'run'
$logs = Join-Path $work 'logs'
$labId = '9e9b0fbe-a432-48ec-b9b0-bb413072c236'
$template = Join-Path $root '.claude\skills\word-automation\assets\word-template.docx'
$embed = Join-Path $buttonDir 'embed-lab-pane-visible.py'
$manifest = Join-Path $buttonDir 'manifest.xml'
$doc = Join-Path $runDir 'category-filters-check.docx'
$regPath = 'HKCU:\Software\Microsoft\Office\16.0\WEF\Developer'
$wordExe = if ($env:STYLISTIC_E2E_WORD) { $env:STYLISTIC_E2E_WORD } else { 'C:\Program Files\Microsoft Office\root\Office16\WINWORD.EXE' }
$pidFile = Join-Path $logs 'word.pid'
$accessLog = Join-Path $logs 'access.log'
$apiLog = Join-Path $logs 'api.log'
$seedLog = Join-Path $logs 'lab-seed.log'
$log = Join-Path $logs 'one-window.log'
$script:ownedPid = 0
$script:registered = $false

. (Join-Path $buttonDir 'word-button-common.ps1')

try {
  $baseline = @(Get-Process WINWORD -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })
  Set-Content -LiteralPath $log -Value "one-window launch at $((Get-Date).ToString('o')) baseline=$($baseline -join ',')"
  if ($baseline.Count -gt 0) { throw "baseline WINWORD pids present: $($baseline -join ','); cold start requires none (leaving user Word alone)" }
  $existing = Get-ItemProperty -Path $regPath -Name $labId -ErrorAction SilentlyContinue
  if ($existing) { throw "lab manifest id already registered: $($existing.$labId)" }

  $health = & curl.exe -sk --max-time 3 https://localhost:3012/health
  if ($LASTEXITCODE -ne 0 -or $health -ne 'ok') { throw 'lab server is not healthy on https://localhost:3012' }
  $armCode = & curl.exe -sk -o NUL -w '%{http_code}' -X POST --max-time 3 https://localhost:3012/lab-arm-seed
  if ($LASTEXITCODE -ne 0 -or $armCode -ne '204') { throw "lab server did not arm seed mode (HTTP $armCode)" }

  New-Item -ItemType Directory -Force -Path $runDir, $logs | Out-Null
  if (Test-Path -LiteralPath $doc) { Remove-Item -LiteralPath $doc -Force }
  if (Test-Path -LiteralPath $seedLog) { Remove-Item -LiteralPath $seedLog -Force }
  $hashBefore = (Get-FileHash -LiteralPath $template -Algorithm SHA256).Hash
  Copy-Item -LiteralPath $template -Destination $doc -Force
  & uv run python -I $embed $doc $labId | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'embed-lab-pane-visible failed' }
  $hashAfter = (Get-FileHash -LiteralPath $template -Algorithm SHA256).Hash
  if ($hashBefore -ne $hashAfter) { throw 'template hash changed' }

  $accessBefore = if (Test-Path $accessLog) { @(Get-Content -LiteralPath $accessLog).Count } else { 0 }
  $apiBefore = if (Test-Path $apiLog) { @(Get-Content -LiteralPath $apiLog).Count } else { 0 }
  Set-ItemProperty -Path $regPath -Name $labId -Value $manifest
  $script:registered = $true
  $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=$CdpPort --remote-allow-origins=*"
  $proc = Start-Process -FilePath $wordExe -ArgumentList '/x', "`"$doc`"" -PassThru
  Remove-Item Env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS -ErrorAction SilentlyContinue
  $script:ownedPid = $proc.Id
  $script:ownedPid | Set-Content -LiteralPath $pidFile -Encoding ASCII
  $launchTime = Get-Date
  Write-ButtonLog $log "launched Word pid=$($script:ownedPid) cdp=$CdpPort at $($launchTime.ToString('o'))"

  $race = Wait-WordRace -OwnedPid $script:ownedPid -DocName ([IO.Path]::GetFileName($doc)) -ButtonLabel 'Stylistic local check' -LaunchStart $launchTime -AccessLog $accessLog -AccessBefore $accessBefore -PagePattern 'GET /taskpane\.html' -LogPath $log -OverallSeconds $RaceSeconds -ButtonWaitSeconds 30 -ButtonPageWaitSeconds 20
  Write-ButtonLog $log "race outcome=$($race.Outcome) lostReason=$($race.LostReason) buttonInvoked=$($race.ButtonInvoked) buttonWait=$($race.ButtonWait)s"
  if ($race.Outcome -eq 'lost-button-failed') { throw 'race lost and lab ribbon button did not open page' }

  # The page served at /taskpane.html is a harmless waiting shell until we signal the stable pane to load setup.js.
  $transitionAccess = @(Get-Content -LiteralPath $accessLog).Count
  $transitionApi = @(Get-Content -LiteralPath $apiLog).Count
  $startCode = & curl.exe -sk -o NUL -w '%{http_code}' -X POST --max-time 3 https://localhost:3012/lab-seed-start
  if ($LASTEXITCODE -ne 0 -or $startCode -ne '204') { throw "lab server did not accept seed start (HTTP $startCode)" }
  Write-ButtonLog $log "seed start signalled at $((Get-Date).ToString('o'))"
  # The waiting shell loads setup.js, seeds the blank document, posts /lab-log?action=seed, then navigates to the real pane.
  $deadline = $launchTime.AddSeconds($RaceSeconds + $WaitSeconds)
  $seedPassAt = $null; $secondPaneRequestAt = $null; $availabilityAt = $null; $paneTargetAt = $null; $lastError = ''
  while ((Get-Date) -lt $deadline) {
    if (-not (Get-Process -Id $script:ownedPid -ErrorAction SilentlyContinue)) { throw "owned Word pid=$($script:ownedPid) exited before pane was ready" }
    if (-not $seedPassAt -and (Test-Path -LiteralPath $seedLog)) {
      $txt = Get-Content -LiteralPath $seedLog -Raw -ErrorAction SilentlyContinue
      if ($txt -match 'ACTION seed PASS') { $seedPassAt = Get-Date }
    }
    $newAccess = @(Get-Content -LiteralPath $accessLog -ErrorAction SilentlyContinue | Select-Object -Skip $transitionAccess)
    if (-not $secondPaneRequestAt -and @($newAccess | Where-Object { $_ -match 'GET /taskpane\.html' }).Count -gt 0) { $secondPaneRequestAt = Get-Date }
    $newApi = @(Get-Content -LiteralPath $apiLog -ErrorAction SilentlyContinue | Select-Object -Skip $transitionApi)
    if (-not $availabilityAt -and @($newApi | Where-Object { $_ -match 'GET /inquiries/availability' }).Count -gt 0) { $availabilityAt = Get-Date }
    if (-not $paneTargetAt) {
      try {
        $targets = @(Invoke-RestMethod -Uri "http://127.0.0.1:$CdpPort/json/list" -TimeoutSec 2)
        $lab = @($targets | Where-Object { $_.type -eq 'page' -and $_.url -like 'https://localhost:3012/taskpane.html*' -and $_.title -eq 'Stylistic' })
        if ($lab.Count -gt 0) { $paneTargetAt = Get-Date }
      } catch { $lastError = $_.Exception.Message }
    }
    if ($seedPassAt -and $secondPaneRequestAt -and $availabilityAt -and $paneTargetAt) { break }
    Start-Sleep -Milliseconds 300
  }
  $live = Get-Process -Id $script:ownedPid -ErrorAction SilentlyContinue
  if (-not ($seedPassAt -and $secondPaneRequestAt -and $availabilityAt -and $paneTargetAt)) {
    throw "pane transition incomplete: seedPass=$([bool]$seedPassAt) secondPaneRequest=$([bool]$secondPaneRequestAt) availability=$([bool]$availabilityAt) paneTarget=$([bool]$paneTargetAt) word=$($live.MainWindowTitle) cdpErr=$lastError"
  }
  Write-ButtonLog $log "ONE_WINDOW_OK outcome=$($race.Outcome) buttonInvoked=$($race.ButtonInvoked) wordPid=$($script:ownedPid) launch=$($launchTime.ToString('o')) seedPass=$($seedPassAt.ToString('o')) secondPaneRequest=$($secondPaneRequestAt.ToString('o')) availability=$($availabilityAt.ToString('o')) paneTarget=$($paneTargetAt.ToString('o'))"
  Write-Output "ONE_WINDOW_OK outcome=$($race.Outcome) buttonInvoked=$($race.ButtonInvoked) wordPid=$($script:ownedPid) seedPass=$([math]::Round(($seedPassAt-$launchTime).TotalSeconds,2))s secondPaneRequest=$([math]::Round(($secondPaneRequestAt-$seedPassAt).TotalSeconds,2))s afterSeed availability=$([math]::Round(($availabilityAt-$secondPaneRequestAt).TotalSeconds,2))s afterRequest paneTarget=$([math]::Round(($paneTargetAt-$availabilityAt).TotalSeconds,2))s afterAvailability"
} catch {
  if ($script:ownedPid) {
    try {
      $frame = [ButtonWordWindow]::FindOpus([uint32]$script:ownedPid, '')
      if ($frame -ne [IntPtr]::Zero) {
        [ButtonWordCapture]::Capture($frame, (Join-Path $logs 'startup.png'))
        Write-ButtonLog $log 'Captured startup.png'
      }
    } catch { Write-ButtonLog $log "Startup capture failed: $($_.Exception.Message)" }
    Stop-OwnedLabWord -OwnedPid $script:ownedPid -DocPath $doc -RunDir $runDir -LogPath $log; Remove-Item -LiteralPath $pidFile -ErrorAction SilentlyContinue
  }
  if ($script:registered) { Remove-ItemProperty -Path $regPath -Name $labId -ErrorAction SilentlyContinue }
  throw
}
