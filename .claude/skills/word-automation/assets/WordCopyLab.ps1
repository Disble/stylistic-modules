# Helpers to drive a COPY of a Word document in its own Word process
# (COM + UI Automation + PrintWindow). Dot-source after setting two variables:
#
#   $Copy    = 'C:\...\scratch\copia-prueba.docx'   # absolute path of the copy
#   $OrigPid = 35928                                 # Word process holding the user's original (0 if none)
#   . "<skill>\assets\WordCopyLab.ps1"
#
# Every function that acts on a document resolves it with Get-CopyDoc, which
# throws unless the bound document IS the copy. Nothing here may target $OrigPid.
# PowerShell does not hoist functions: keep this file dot-sourced before use.

Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Drawing
Add-Type @"
using System; using System.Runtime.InteropServices;
public class WordCopyLabWin32 {
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint f);
  [DllImport("user32.dll")] public static extern IntPtr PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  public struct RECT { public int L, T, R, B; }
}
"@
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Text;

public static class WordCopyLabWindow {
  delegate bool EnumProc(IntPtr hwnd, IntPtr unused);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr parent, EnumProc proc, IntPtr unused);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr hwnd, StringBuilder name, int size);
  [DllImport("oleacc.dll")] static extern int AccessibleObjectFromWindow(IntPtr hwnd, uint id, ref Guid iid, [MarshalAs(UnmanagedType.IDispatch)] out object window);
  const uint OBJID_NATIVEOM = 0xFFFFFFF0;
  static Guid IID_IDispatch = new Guid("00020400-0000-0000-C000-000000000046");

  // The Word Window object of one document window. Never use GetActiveObject:
  // it returns whichever Word registered first, which may be the user's.
  public static object Of(IntPtr frame) {
    IntPtr document = IntPtr.Zero;
    EnumChildWindows(frame, (hwnd, unused) => {
      var name = new StringBuilder(16);
      GetClassName(hwnd, name, name.Capacity);
      if (name.ToString() != "_WwG") return true;
      document = hwnd;
      return false;
    }, IntPtr.Zero);
    if (document == IntPtr.Zero) return null;
    object window;
    return AccessibleObjectFromWindow(document, OBJID_NATIVEOM, ref IID_IDispatch, out window) == 0 ? window : null;
  }
}
"@

$WinWordExe = 'C:\Program Files\Microsoft Office\root\Office16\WINWORD.EXE'
$script:CopyPid = 0

# Returns the Word.Application of the process this script started, read from
# that process's own window object (never GetActiveObject).
function Get-WordAppForWindow([int]$ProcId) {
  $p = Get-Process -Id $ProcId -ErrorAction Stop
  if ($p.MainWindowHandle -eq 0) { throw "process $ProcId has no window" }
  $window = [WordCopyLabWindow]::Of([IntPtr]$p.MainWindowHandle)
  if (-not $window) { throw "process $ProcId shows no Word document window" }
  $window.Application
}

function Get-CopyDoc {
  $d = [Runtime.InteropServices.Marshal]::BindToMoniker($Copy)
  if ($d.FullName -ne $Copy) { throw "WRONG DOC $($d.FullName)" }
  $d
}

function Get-CopyPid {
  if ($script:CopyPid -and (Get-Process -Id $script:CopyPid -ErrorAction SilentlyContinue)) { return $script:CopyPid }
  $stem = [IO.Path]::GetFileNameWithoutExtension($Copy)
  (Get-Process WINWORD -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle -like "$stem*" }).Id
}

function Get-WindowState([int]$ProcId) {
  $h = (Get-Process -Id $ProcId).MainWindowHandle
  $r = New-Object WordCopyLabWin32+RECT
  [WordCopyLabWin32]::GetWindowRect($h, [ref]$r) | Out-Null
  @{ r = $r; iconic = [WordCopyLabWin32]::IsIconic($h) }
}

function Test-Inside($r, $x, $y) { $x -ge $r.L -and $x -le $r.R -and $y -ge $r.T -and $y -le $r.B }

# Starts the copy in a NEW Word process (/x), so it never shares an instance with the original.
# A normal launch is absorbed by an existing Word, even one without a window; always use /x or /n.
function Start-CopyWord {
  if ($OrigPid -and (Get-Process -Id $OrigPid -ErrorAction SilentlyContinue) -eq $null) { throw "original pid $OrigPid not running; re-check before starting" }
  $started = Start-Process $WinWordExe -ArgumentList '/x', "`"$Copy`"" -PassThru
  $script:CopyPid = $started.Id
  $deadline = (Get-Date).AddSeconds(45)
  while ((Get-Date) -lt $deadline) {
    $p = Get-Process -Id $script:CopyPid -ErrorAction SilentlyContinue
    if ($p -and $p.MainWindowHandle -ne 0) { break }
    Start-Sleep -Milliseconds 500
  }
  "copy pid=$(Get-CopyPid)"
}

# Dev add-ins show a "WebView Stop On Load" dialog as the process main window; answer IDOK.
function Close-WebViewStopOnLoad([int]$ProcId) {
  $p = Get-Process -Id $ProcId
  if ($p.MainWindowTitle -ne 'WebView Stop On Load') { return "no dialog (title='$($p.MainWindowTitle)')" }
  [WordCopyLabWin32]::PostMessage($p.MainWindowHandle, 0x111, [IntPtr]1, [IntPtr]0) | Out-Null
  'posted IDOK'
}

# Invokes the Index-th element named $Name whose center lies inside the copy's
# window and outside the original's. Task pane (WebView2) elements live in
# another process, so search from the desktop root and filter by geometry.
function Invoke-InCopy([string]$Name, [int]$Index = 0) {
  $me = Get-WindowState (Get-CopyPid)
  if ($me.iconic) { throw 'copy window minimized' }
  $ot = if ($OrigPid) { Get-WindowState $OrigPid } else { $null }
  $A = [System.Windows.Automation.AutomationElement]
  $c = New-Object System.Windows.Automation.PropertyCondition($A::NameProperty, $Name)
  $inv = @()
  foreach ($e in $A::RootElement.FindAll([System.Windows.Automation.TreeScope]::Descendants, $c)) {
    $b = $e.Current.BoundingRectangle; $cx = $b.X + $b.Width / 2; $cy = $b.Y + $b.Height / 2
    if (-not (Test-Inside $me.r $cx $cy)) { continue }
    if ($ot -and -not $ot.iconic -and (Test-Inside $ot.r $cx $cy)) { continue }
    $p = $null
    if ($e.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$p)) { $inv += , @($e, $p) }
  }
  if ($inv.Count -le $Index) { return "NOT FOUND $Name (invokable=$($inv.Count))" }
  $inv[$Index][1].Invoke(); "invoked $Name (invokable=$($inv.Count))"
}

function Save-CopyScreenshot([string]$Out) {
  $h = (Get-Process -Id (Get-CopyPid)).MainWindowHandle
  $r = New-Object WordCopyLabWin32+RECT
  [WordCopyLabWin32]::GetWindowRect($h, [ref]$r) | Out-Null
  $bmp = New-Object System.Drawing.Bitmap ($r.R - $r.L), ($r.B - $r.T)
  $g = [System.Drawing.Graphics]::FromImage($bmp); $hdc = $g.GetHdc()
  [WordCopyLabWin32]::PrintWindow($h, $hdc, 2) | Out-Null
  $g.ReleaseHdc($hdc); $g.Dispose(); $bmp.Save($Out); "saved $Out"
}

# 3 = Print Layout, 1 = Draft.
function Set-CopyView([int]$ViewType) { $d = Get-CopyDoc; $d.ActiveWindow.View.Type = $ViewType; "view=$($d.ActiveWindow.View.Type)" }

# Selects ~$Chars characters starting at $Fraction of the document's paragraphs.
function Select-CopyRange([double]$Fraction, [int]$Chars) {
  $doc = Get-CopyDoc; $n = $doc.Paragraphs.Count; $s = [Math]::Max(1, [int]($n * $Fraction)); $i = $s; $len = 0
  while ($len -lt $Chars -and $i -le $n) { $len += $doc.Paragraphs.Item($i).Range.Text.Length; $i++ }
  $r = $doc.Range($doc.Paragraphs.Item($s).Range.Start, $doc.Paragraphs.Item($i - 1).Range.End)
  $r.Select()
  "selected paras $s..$($i - 1) ccs=$($r.ContentControls.Count) revs=$($r.Revisions.Count) comments=$($r.Comments.Count)"
}

# GUARDRAIL: analysis without a selection sends the whole manuscript (>1M chars)
# and burns the model quota. Returns $true only for a 1..5000-char selection in the copy.
function Test-AnalysisSelection {
  $doc = Get-CopyDoc; $app = $doc.Application
  $len = $app.Selection.Range.End - $app.Selection.Range.Start
  ($app.ActiveDocument.FullName -eq $Copy) -and $len -ge 1 -and $len -le 5000
}

function Invoke-GuardedAnalysis {
  if (-not (Test-AnalysisSelection)) { return 'GUARD BLOCKED: no 1..5000-char selection in the copy' }
  Start-Sleep 3
  if (-not (Test-AnalysisSelection)) { return 'GUARD BLOCKED at click' }
  Invoke-InCopy 'Analizar y sugerir'
}

# Quits the owned copy instance without saving. Closing with WM_CLOSE leaves
# "Save your changes?" dialogs open (also for blank DocumentN windows).
# Stop a process only by the PID this script started, after Quit(0) on its own instance.
function Stop-CopyWord {
  $pid = Get-CopyPid
  if (-not $pid) { return 'no owned Word process found' }
  $doc = Get-CopyDoc
  $app = Get-WordAppForWindow $pid
  if ($app.Documents.Count -ne 1) {
    $doc.Close(0)
    "instance has $($app.Documents.Count) docs: closed the copy only"
  } else {
    $doc.Close(0)
    if ($app.Documents.Count -eq 0) { $app.Quit(0); 'quit copy instance' } else { 'closed copy; other documents remained' }
  }
  $deadline = (Get-Date).AddSeconds(15)
  while ((Get-Date) -lt $deadline) {
    if (-not (Get-Process -Id $pid -ErrorAction SilentlyContinue)) { break }
    Start-Sleep -Milliseconds 500
  }
  if (Get-Process -Id $pid -ErrorAction SilentlyContinue) {
    Stop-Process -Id $pid -Force
    "force-stopped owned pid $pid after Quit(0)"
  }
  $lock = Join-Path (Split-Path -Parent $Copy) ("~`$" + [IO.Path]::GetFileName($Copy))
  for ($i = 0; $i -lt 5 -and (Test-Path -LiteralPath $lock); $i++) {
    try { Remove-Item -LiteralPath $lock -Force -ErrorAction Stop } catch { Start-Sleep -Seconds 1 }
  }
  if (Get-Process -Id $pid -ErrorAction SilentlyContinue) { "STILL RUNNING pid=$pid" } else { "owned pid $pid gone" }
}
