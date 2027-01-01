Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Drawing
Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class ButtonWordWindow {
  public delegate bool EnumProc(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc proc, IntPtr p);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
  public static IntPtr FindOpus(uint pid, string titleNeedle) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((h, p) => {
      uint owner; GetWindowThreadProcessId(h, out owner);
      if (pid != 0 && owner != pid) return true;
      var cls = new StringBuilder(64); GetClassName(h, cls, 64);
      if (cls.ToString() != "OpusApp" || !IsWindowVisible(h)) return true;
      var txt = new StringBuilder(512); GetWindowText(h, txt, 512);
      if (txt.Length == 0) return true;
      if (!string.IsNullOrEmpty(titleNeedle) && !txt.ToString().Contains(titleNeedle)) return true;
      found = h; return false;
    }, IntPtr.Zero);
    return found;
  }
}
public class ButtonWordCapture {
  public struct Rect { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out Rect r);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint flags);
  public static void Capture(IntPtr frame, string path) {
    Rect bounds;
    if (frame == IntPtr.Zero || !GetWindowRect(frame, out bounds)) throw new InvalidOperationException("Lab window unavailable");
    int width = bounds.Right - bounds.Left;
    int height = bounds.Bottom - bounds.Top;
    if (width <= 0 || height <= 0) throw new InvalidOperationException("Lab window has no size");
    using (var bitmap = new System.Drawing.Bitmap(width, height)) {
      using (var graphics = System.Drawing.Graphics.FromImage(bitmap)) {
        var dc = graphics.GetHdc();
        try {
          if (!PrintWindow(frame, dc, 2)) throw new InvalidOperationException("PrintWindow failed");
        } finally { graphics.ReleaseHdc(dc); }
      }
      bitmap.Save(path, System.Drawing.Imaging.ImageFormat.Png);
    }
  }
}
"@ -ReferencedAssemblies System.Drawing.dll

function Write-ButtonLog([string]$Path, [string]$Message) {
  $line = "$(Get-Date -Format o) $Message"
  if ($Path) { [IO.File]::AppendAllText($Path, $line + "`r`n") }
  Write-Output $Message
}

function Get-OAlertsSince([datetime]$Since) {
  @(Get-WinEvent -LogName 'OAlerts' -ErrorAction SilentlyContinue | Where-Object { $_.TimeCreated -ge $Since } | Sort-Object TimeCreated)
}

function Format-OAlerts($Events) {
  $out = @()
  foreach ($ev in @($Events)) {
    $msg = ($ev.Message -replace "`r?`n", ' | ')
    $out += ("{0:o} Id={1} Provider={2} Message={3}" -f $ev.TimeCreated, $ev.Id, $ev.ProviderName, $msg)
  }
  return $out
}

function Get-ActivationSummary([datetime]$LaunchStart) {
  $events = Get-OAlertsSince $LaunchStart
  $activations = @()
  foreach ($ev in $events) {
    $msg = $ev.Message -replace "`r?`n", ' '
    if ($msg -match 'Activated App\s+Id=([0-9a-fA-F-]+),\s*DisplayName=([^,]+)') {
      $activations += [pscustomobject]@{
        Time = $ev.TimeCreated
        Id = $Matches[1]
        Name = $Matches[2].Trim()
        Message = $msg
      }
    }
  }
  return @{ Events = $events; Activations = $activations }
}

function Test-SettledWindow([IntPtr]$Frame, [string]$ButtonLabel) {
  $result = @{
    Frame = $Frame
    ButtonFound = $false
    ButtonControlType = ''
    ButtonClassName = ''
    ButtonInvokable = $false
    ButtonCandidates = @()
    Loading = $false
    LoadingTexts = @()
    HomeSelected = $null
    HomeFound = $false
    Tabs = @()
  }
  if ($Frame -eq [IntPtr]::Zero) { return $result }
  $root = [System.Windows.Automation.AutomationElement]::FromHandle($Frame)
  $all = $root.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
  $tabItems = @()
  foreach ($e in $all) {
    try {
      $name = $e.Current.Name
      $type = $e.Current.ControlType.ProgrammaticName
      if ($name -and $name -match 'Stylistic|local|Lab|check') {
        $diag = "uia-match name='$name' type=$type class=$($e.Current.ClassName)"
        if (-not $result.ContainsKey('Diag')) { $result['Diag'] = @() }
        if ($result['Diag'] -notcontains $diag) { $result['Diag'] += $diag }
      }
      if ($type -eq 'ControlType.TabItem') {
        $sel = $false
        try { $sp = $e.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern); $sel = $sp.Current.IsSelected } catch { }
        $tabItems += @{ Element = $e; Name = $name; Selected = $sel }
        if ($name -match '^(Home|Inicio)$') {
          $result.HomeFound = $true
          $result.HomeSelected = $sel
        }
      }
      if ($name -eq $ButtonLabel) {
        $invokable = $false
        $p = $null
        if ($e.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$p)) { $invokable = $true }
        $cand = @{ ControlType = $type; ClassName = $e.Current.ClassName; Name = $name; Invokable = $invokable; Element = $e }
        $result.ButtonCandidates += $cand
        if ($type -eq 'ControlType.Button' -and $invokable) {
          $result.ButtonFound = $true
          $result.ButtonControlType = $type
          $result.ButtonClassName = $e.Current.ClassName
          $result.ButtonInvokable = $true
        }
      }
      if ($name -and $name -match 'Loading Add-ins') {
        $result.Loading = $true
        $result.LoadingTexts += $name
      }
    } catch { }
  }
  $result.Tabs = @($tabItems | ForEach-Object { "$($_.Name):selected=$($_.Selected)" })
  return $result
}

function Select-HomeTabIfNeeded([IntPtr]$Frame, [string]$LogPath) {
  $root = [System.Windows.Automation.AutomationElement]::FromHandle($Frame)
  $tabCond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::TabItem)
  $tabs = $root.FindAll([System.Windows.Automation.TreeScope]::Descendants, $tabCond)
  foreach ($tab in $tabs) {
    try {
      if ($tab.Current.Name -match '^(Home|Inicio)$') {
        $sp = $tab.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern)
        $was = $sp.Current.IsSelected
        if (-not $was) {
          $sp.Select()
          Write-ButtonLog $LogPath "Home tab was not selected; selected it with UI Automation SelectionItemPattern.Select()"
          Start-Sleep -Milliseconds 600
        } else {
          Write-ButtonLog $LogPath "Home tab already selected (found via ControlType.TabItem name '$($tab.Current.Name)')"
        }
        return $true
      }
    } catch { }
  }
  Write-ButtonLog $LogPath "Home tab not found in ribbon tab list"
  return $false
}

function Wait-WordSettled([int]$OwnedPid, [string]$DocName, [string]$ButtonLabel, [datetime]$LaunchStart, [string]$LogPath, [int]$LimitSeconds = 30) {
  $waitStart = Get-Date
  $deadline = $waitStart.AddSeconds($LimitSeconds)
  $settledSince = $null
  $lastState = ''
  $homeChecked = $false
  $final = $null
  while ((Get-Date) -lt $deadline) {
    if (-not (Get-Process -Id $OwnedPid -ErrorAction SilentlyContinue)) { throw "owned Word pid=$OwnedPid exited while waiting to settle" }
    $live = Get-Process -Id $OwnedPid -ErrorAction SilentlyContinue
    if ($live -and $live.MainWindowTitle -eq 'WebView Stop On Load') {
      [ButtonWordWindow]::PostMessage($live.MainWindowHandle, 0x111, [IntPtr]1, [IntPtr]0) | Out-Null
    }
    $frame = [ButtonWordWindow]::FindOpus([uint32]$OwnedPid, $DocName)
    $state = Test-SettledWindow $frame $ButtonLabel
    if ($frame -ne [IntPtr]::Zero -and -not $state.ButtonFound -and -not $homeChecked) {
      $homeChecked = $true
      Select-HomeTabIfNeeded $frame $LogPath | Out-Null
      continue
    }
    $act = Get-ActivationSummary $LaunchStart
    $installed = @($act.Activations | Where-Object { $_.Id -ieq '5d0c6b1e-7f2a-4c3e-9b8d-1a2f3e4c5d6e' }).Count -gt 0
    $lab = @($act.Activations | Where-Object { $_.Id -ieq '9e9b0fbe-a432-48ec-b9b0-bb413072c236' }).Count -gt 0
    $both = $installed -and $lab
    $ribbonReady = $state.ButtonFound -and (-not $state.Loading)
    $settledCandidate = $state.ButtonFound -and (-not $state.Loading) -and ($both -or $ribbonReady)
    $branch = if ($settledCandidate) { if ($both) { 'both-activated' } else { 'ribbon-ready-no-loading' } } else { 'not-settled' }
    $short = "frame=$([IntPtr]$frame -ne [IntPtr]::Zero) button=$($state.ButtonFound) loading=$($state.Loading) installed=$installed lab=$lab branch=$branch"
        if ($short -ne $lastState) {
      $lastState = $short
      Write-ButtonLog $LogPath "settle poll t+$([math]::Round(((Get-Date)-$LaunchStart).TotalSeconds,2))s $short"
      if ($state.ContainsKey('Diag')) {
        foreach ($diag in $state.Diag) { Write-ButtonLog $LogPath "  $diag" }
      }
    }
    if ($settledCandidate) {
      if ($null -eq $settledSince) { $settledSince = Get-Date }
      if (((Get-Date) - $settledSince).TotalSeconds -ge 2) {
        $final = @{
          Frame = $frame
          ElapsedFromLaunch = [math]::Round(((Get-Date) - $LaunchStart).TotalSeconds, 2)
          ElapsedFromWait = [math]::Round(((Get-Date) - $waitStart).TotalSeconds, 2)
          Branch = $branch
          ButtonControlType = $state.ButtonControlType
          ButtonClassName = $state.ButtonClassName
          HomeSelected = $state.HomeSelected
          Tabs = $state.Tabs
          Activations = $act.Activations
          Events = $act.Events
          Loading = $state.Loading
        }
        break
      }
    } else {
      $settledSince = $null
    }
    Start-Sleep -Milliseconds 400
  }
  if ($null -eq $final) { throw "Word did not settle within $LimitSeconds s (last: $lastState)" }
  Write-ButtonLog $LogPath "settled after $($final.ElapsedFromLaunch)s from launch ($($final.ElapsedFromWait)s wait) branch=$($final.Branch) button=$($final.ButtonControlType)/$($final.ButtonClassName) homeSelected=$($final.HomeSelected)"
  foreach ($a in $final.Activations) {
    Write-ButtonLog $LogPath "activation $($a.Time.ToString('o')) id=$($a.Id) name=$($a.Name)"
  }
  return $final
}

function Invoke-LabButton([IntPtr]$Frame, [string]$ButtonLabel, [string]$LogPath) {
  $root = [System.Windows.Automation.AutomationElement]::FromHandle($Frame)
  $cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::NameProperty, $ButtonLabel)
  $found = $root.FindAll([System.Windows.Automation.TreeScope]::Descendants, $cond)
  $chosen = $null
  foreach ($e in $found) {
    try {
      $type = $e.Current.ControlType.ProgrammaticName
      $p = $null
      $invokable = $e.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$p)
      Write-ButtonLog $LogPath "button candidate name='$($e.Current.Name)' type=$type class=$($e.Current.ClassName) invokable=$invokable"
      if ($type -eq 'ControlType.Button' -and $invokable) { $chosen = @{ Element = $e; Pattern = $p } }
    } catch { }
  }
  if ($null -eq $chosen) { throw "Lab ribbon button '$ButtonLabel' with InvokePattern not found inside owned OpusApp frame" }
  $before = Get-Date
  $chosen.Pattern.Invoke()
  Write-ButtonLog $LogPath "invoked lab button '$ButtonLabel' via InvokePattern at $((Get-Date).ToString('o')) in $([math]::Round(((Get-Date)-$before).TotalMilliseconds,1)) ms"
  return $true
}

function Get-RaceInfo([datetime]$Since) {
  $summary = Get-ActivationSummary $Since
  $installed = $null; $lab = $null
  foreach ($a in $summary.Activations) {
    if ($a.Id -ieq '5d0c6b1e-7f2a-4c3e-9b8d-1a2f3e4c5d6e' -and -not $installed) { $installed = $a.Time }
    if ($a.Id -ieq '9e9b0fbe-a432-48ec-b9b0-bb413072c236' -and -not $lab) { $lab = $a.Time }
  }
  $errors = @($summary.Events | Where-Object { $_.Message -match 'Add-in Error|could not be started|0x8004308D' })
  return @{ InstalledTime = $installed; LabTime = $lab; Errors = $errors; Events = $summary.Events; Activations = $summary.Activations }
}

function Get-AddinErrorUi([int]$OwnedPid) {
  $lines = @()
  try {
    $winCond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ProcessIdProperty, $OwnedPid)
    $windows = [System.Windows.Automation.AutomationElement]::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children, $winCond)
    foreach ($win in $windows) {
      try {
        $all = $win.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
        foreach ($e in $all) {
          try {
            $name = $e.Current.Name
            $help = $e.Current.HelpText
            $pat = 'Add-in Error|could not be started|restart|retry|Reiniciar|Reintentar|error de complemento|no se pudo iniciar'
            if (($name -and $name -match $pat) -or ($help -and $help -match $pat)) {
              $line = "type=$($e.Current.ControlType.ProgrammaticName) class=$($e.Current.ClassName) id=$($e.Current.AutomationId) enabled=$($e.Current.IsEnabled) name='$name' help='$help'"
              if ($lines -notcontains $line) { $lines += $line }
            }
          } catch { }
        }
      } catch { }
    }
  } catch { }
  return $lines
}

function Get-NewPageSignal([string]$AccessLog, [int]$Before, [string]$Pattern) {
  if (-not (Test-Path -LiteralPath $AccessLog)) { return @{ Found = $false; Lines = @() } }
  $new = @(Get-Content -LiteralPath $AccessLog -ErrorAction SilentlyContinue | Select-Object -Skip $Before)
  $m = @($new | Where-Object { $_ -match $Pattern })
  return @{ Found = ($m.Count -gt 0); Lines = $m }
}

function Wait-LabButtonReady([int]$OwnedPid, [string]$DocName, [string]$ButtonLabel, [string]$LogPath, [int]$TimeoutSeconds = 30) {
  $start = Get-Date
  $deadline = $start.AddSeconds($TimeoutSeconds)
  $homeChecked = $false
  $loggedWait = $false
  while ((Get-Date) -lt $deadline) {
    if (-not (Get-Process -Id $OwnedPid -ErrorAction SilentlyContinue)) { throw "owned Word pid=$OwnedPid exited while waiting for lab ribbon button" }
    $live = Get-Process -Id $OwnedPid -ErrorAction SilentlyContinue
    if ($live -and $live.MainWindowTitle -eq 'WebView Stop On Load') {
      [ButtonWordWindow]::PostMessage($live.MainWindowHandle, 0x111, [IntPtr]1, [IntPtr]0) | Out-Null
    }
    $frame = [ButtonWordWindow]::FindOpus([uint32]$OwnedPid, $DocName)
    if ($frame -ne [IntPtr]::Zero) {
      $state = Test-SettledWindow $frame $ButtonLabel
      if ($state.ButtonFound) {
        Write-ButtonLog $LogPath "lab ribbon button '$ButtonLabel' visible after $([math]::Round(((Get-Date)-$start).TotalSeconds,2))s wait (type=$($state.ButtonControlType) class=$($state.ButtonClassName) homeSelected=$($state.HomeSelected) loading=$($state.Loading))"
        return @{ Frame = $frame; State = $state; Elapsed = [math]::Round(((Get-Date)-$start).TotalSeconds, 2) }
      }
      if (-not $homeChecked -and -not $state.ButtonFound) {
        $homeChecked = $true
        Select-HomeTabIfNeeded $frame $LogPath | Out-Null
      }
    }
    Start-Sleep -Milliseconds 400
  }
  throw "lab ribbon button '$ButtonLabel' did not appear within $TimeoutSeconds s"
}

function Wait-WordRace {
  param(
    [int]$OwnedPid, [string]$DocName, [string]$ButtonLabel, [datetime]$LaunchStart,
    [string]$AccessLog, [int]$AccessBefore, [string]$PagePattern, [string]$LogPath,
    [int]$OverallSeconds = 60, [int]$ButtonWaitSeconds = 30, [int]$ButtonPageWaitSeconds = 20
  )
  $deadline = $LaunchStart.AddSeconds($OverallSeconds)
  $lostReason = $null; $lostAt = $null; $errorUiLogged = $false; $page = @{ Found = $false; Lines = @() }
  $loggedActive = ''
  while ((Get-Date) -lt $deadline) {
    if (-not (Get-Process -Id $OwnedPid -ErrorAction SilentlyContinue)) { throw "owned Word pid=$OwnedPid exited while monitoring race" }
    $live = Get-Process -Id $OwnedPid -ErrorAction SilentlyContinue
    if ($live -and $live.MainWindowTitle -eq 'WebView Stop On Load') {
      [ButtonWordWindow]::PostMessage($live.MainWindowHandle, 0x111, [IntPtr]1, [IntPtr]0) | Out-Null
    }
    $race = Get-RaceInfo $LaunchStart
    $page = Get-NewPageSignal $AccessLog $AccessBefore $PagePattern
    $activationKey = "lab=$($race.LabTime) installed=$($race.InstalledTime) errors=$($race.Errors.Count)"
    if ($activationKey -ne $loggedActive) {
      $loggedActive = $activationKey
      Write-ButtonLog $LogPath "race state t+$([math]::Round(((Get-Date)-$LaunchStart).TotalSeconds,2))s lab=$($race.LabTime) installed=$($race.InstalledTime) addinErrors=$($race.Errors.Count) pageSignal=$($page.Found)"
    }
    if ($race.Errors.Count -gt 0 -and -not $errorUiLogged) {
      $errorUiLogged = $true
      foreach ($ev in $race.Errors) {
        $msg = ($ev.Message -replace "`r?`n", ' | ')
        Write-ButtonLog $LogPath "Add-in Error event at $($ev.TimeCreated.ToString('o')): $msg"
      }
      $errUi = Get-AddinErrorUi $OwnedPid
      if ($errUi.Count -eq 0) { Write-ButtonLog $LogPath "Add-in Error UI elements: none found by UI Automation" }
      else { foreach ($line in $errUi) { Write-ButtonLog $LogPath "Add-in Error UI element: $line" } }
    }
    if (-not $lostReason) {
      if ($race.InstalledTime -and (-not $race.LabTime -or $race.InstalledTime -lt $race.LabTime)) {
        $lostReason = 'installed-first'; $lostAt = $race.InstalledTime
        Write-ButtonLog $LogPath "RACE LOST at $($lostAt.ToString('o')) (t+$([math]::Round(($lostAt-$LaunchStart).TotalSeconds,2))s): installed Stylistic activated before lab"
      } elseif ($race.Errors.Count -gt 0) {
        $lostReason = 'add-in-error'; $lostAt = $race.Errors[0].TimeCreated
        Write-ButtonLog $LogPath "RACE LOST at $($lostAt.ToString('o')) (t+$([math]::Round(($lostAt-$LaunchStart).TotalSeconds,2))s): Add-in Error 0x8004308D"
      } elseif ($race.LabTime -and -not $page.Found -and ((Get-Date) - $race.LabTime).TotalSeconds -ge 8) {
        $lostReason = 'no-page-8s-after-lab'; $lostAt = Get-Date
        Write-ButtonLog $LogPath "RACE LOST at $((Get-Date).ToString('o')) (t+$([math]::Round(((Get-Date)-$LaunchStart).TotalSeconds,2))s): no page signal 8 s after lab activated at $($race.LabTime.ToString('o'))"
      }
    }
    if ($page.Found -and -not $lostReason -and $race.LabTime -and (-not $race.InstalledTime -or $race.LabTime -lt $race.InstalledTime)) {
      Write-ButtonLog $LogPath "RACE WON at $((Get-Date).ToString('o')) (t+$([math]::Round(((Get-Date)-$LaunchStart).TotalSeconds,2))s): lab=$($race.LabTime.ToString('o')) installed=$($race.InstalledTime) page signal=$($page.Lines -join ' ; ')"
      return @{ Outcome = 'won'; Race = $race; Page = $page; LostReason = $null; LostAt = $null; ButtonInvoked = $false; ButtonWait = 0; ErrorUi = @() }
    }
    if ($lostReason) { break }
    Start-Sleep -Milliseconds 300
  }
  if (-not $lostReason) {
    if ($page.Found) {
      $race = Get-RaceInfo $LaunchStart
      Write-ButtonLog $LogPath "page signal arrived; race outcome uncertain but page present; treating as page-present"
      return @{ Outcome = 'page-present'; Race = $race; Page = $page; LostReason = $null; LostAt = $null; ButtonInvoked = $false; ButtonWait = 0; ErrorUi = @() }
    }
    throw "no page signal and no race result within $OverallSeconds s"
  }
  Start-Sleep -Milliseconds 300
  $errUiBefore = Get-AddinErrorUi $OwnedPid
  foreach ($line in $errUiBefore) { Write-ButtonLog $LogPath "Add-in Error UI element before button: $line" }
  $btn = Wait-LabButtonReady -OwnedPid $OwnedPid -DocName $DocName -ButtonLabel $ButtonLabel -LogPath $LogPath -TimeoutSeconds $ButtonWaitSeconds
  $errUiAtButton = Get-AddinErrorUi $OwnedPid
  foreach ($line in $errUiAtButton) { Write-ButtonLog $LogPath "Add-in Error UI element at button: $line" }
  Invoke-LabButton -Frame $btn.Frame -ButtonLabel $ButtonLabel -LogPath $LogPath | Out-Null
  $invokedAt = Get-Date
  $accessAtInvoke = if (Test-Path -LiteralPath $AccessLog) { @(Get-Content -LiteralPath $AccessLog).Count } else { 0 }
  $pageAfter = @{ Found = $false; Lines = @() }
  $waitDeadline = $invokedAt.AddSeconds($ButtonPageWaitSeconds)
  while ((Get-Date) -lt $waitDeadline) {
    if (-not (Get-Process -Id $OwnedPid -ErrorAction SilentlyContinue)) { break }
    $pageAfter = Get-NewPageSignal $AccessLog $accessAtInvoke $PagePattern
    if ($pageAfter.Found) { break }
    Start-Sleep -Milliseconds 300
  }
  $raceAfter = Get-RaceInfo $LaunchStart
  if ($pageAfter.Found) {
    Write-ButtonLog $LogPath "button opened page: page signal after $([math]::Round(((Get-Date)-$invokedAt).TotalSeconds,2))s (t+$([math]::Round(((Get-Date)-$LaunchStart).TotalSeconds,2))s): $($pageAfter.Lines -join ' ; ')"
    return @{ Outcome = 'lost-button-opened'; Race = $raceAfter; Page = $pageAfter; LostReason = $lostReason; LostAt = $lostAt; ButtonInvoked = $true; ButtonWait = $btn.Elapsed; ErrorUi = $errUiBefore }
  }
  $errUiAfter = Get-AddinErrorUi $OwnedPid
  foreach ($line in $errUiAfter) { Write-ButtonLog $LogPath "Add-in Error UI element after button timeout: $line" }
  Write-ButtonLog $LogPath "button did not produce page signal within $ButtonPageWaitSeconds s"
  return @{ Outcome = 'lost-button-failed'; Race = $raceAfter; Page = $pageAfter; LostReason = $lostReason; LostAt = $lostAt; ButtonInvoked = $true; ButtonWait = $btn.Elapsed; ErrorUi = $errUiBefore }
}

function Stop-OwnedLabWord([int]$OwnedPid, [string]$DocPath, [string]$RunDir, [string]$LogPath) {
  if (-not $OwnedPid) { return }
  if (Get-Process -Id $OwnedPid -ErrorAction SilentlyContinue) {
    try {
      $d = [Runtime.InteropServices.Marshal]::BindToMoniker($DocPath)
      if ($d.FullName -eq $DocPath) {
        $app = $d.Application
        $d.Close(0)
        Start-Sleep -Milliseconds 300
        if ($app.Documents.Count -eq 0) { $app.Quit(0) }
        else { Write-ButtonLog $LogPath "owned Word still has $($app.Documents.Count) other document(s); leaving it alone" }
      } else { Write-ButtonLog $LogPath "WRONG DOC $($d.FullName); leaving Word alone" }
    } catch { Write-ButtonLog $LogPath "close via COM failed: $($_.Exception.Message)" }
    $deadline = (Get-Date).AddSeconds(25)
    while ((Get-Date) -lt $deadline -and (Get-Process -Id $OwnedPid -ErrorAction SilentlyContinue)) { Start-Sleep -Milliseconds 400 }
    if (Get-Process -Id $OwnedPid -ErrorAction SilentlyContinue) {
      $canStop = $false
      try {
        $d2 = [Runtime.InteropServices.Marshal]::BindToMoniker($DocPath)
        if ($d2.FullName -eq $DocPath) { $app2 = $d2.Application; $canStop = ($app2.Documents.Count -eq 0) }
      } catch { }
      if ($canStop) {
        Stop-Process -Id $OwnedPid -Force -ErrorAction SilentlyContinue
        Write-ButtonLog $LogPath "force-stopped owned Word pid=$OwnedPid after close with no documents left"
      } else {
        Write-ButtonLog $LogPath "owned Word pid=$OwnedPid still alive but documents remain; refusing to force"
      }
    }
  }
  if (Get-Process -Id $OwnedPid -ErrorAction SilentlyContinue) { Write-ButtonLog $LogPath "owned Word pid=$OwnedPid STILL RUNNING" }
  else { Write-ButtonLog $LogPath "owned Word pid=$OwnedPid gone" }
  if ($RunDir) {
    for ($i = 0; $i -lt 12; $i++) {
      $locks = @(Get-ChildItem -LiteralPath $RunDir -Filter '~$*' -Force -ErrorAction SilentlyContinue)
      if ($locks.Count -eq 0) { break }
      foreach ($lock in $locks) {
        try { Remove-Item -LiteralPath $lock.FullName -Force -ErrorAction Stop } catch { Start-Sleep -Milliseconds 700 }
      }
    }
    $left = @(Get-ChildItem -LiteralPath $RunDir -Filter '~$*' -Force -ErrorAction SilentlyContinue)
    if ($left.Count -gt 0) { throw "lock files left in $RunDir" }
  }
}
