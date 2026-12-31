# Creates a fresh Word 2016 test VM and prepares it to edit documents.
# Creating the VM needs an elevated PowerShell session; starting, using and stopping it do not.
#Requires -RunAsAdministrator
param(
  [string]$VmName = 'oldword',
  [string]$Root = 'E:\vm',
  [string]$WordBuild = '16.0.9126.2116'
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'credential.ps1')

if (Get-VM -Name $VmName -ErrorAction SilentlyContinue) {
  throw "VM '$VmName' already exists. Choose another -VmName; this script never deletes or overwrites a VM or disk."
}
$disk = Join-Path $Root "$VmName.vhdx"
if (Test-Path -LiteralPath $disk) {
  throw "Disk '$disk' already exists. Choose another -VmName or -Root; this script never deletes or overwrites a VM or disk."
}
$needed = @('win10-eval.iso', 'odt-setup.exe', 'StylisticHub-Setup-1.12.0.exe')
foreach ($name in $needed) {
  $path = Join-Path $Root $name
  if (-not (Test-Path -LiteralPath $path)) { throw "Missing $path. See docs/word-2016-vm.md for the files needed in -Root." }
}

$password = Initialize-TesterPassword -VmName $VmName -Root $Root
$cred = New-Object System.Management.Automation.PSCredential('tester', (ConvertTo-SecureString $password -AsPlainText -Force))

& (Join-Path $PSScriptRoot 'build-vm.ps1') -VmName $VmName -Root $Root
$deadline = (Get-Date).AddSeconds(600)
while ($true) {
  try {
    Invoke-Command -VMName $VmName -Credential $cred -ScriptBlock { 'ready' } -ErrorAction Stop | Out-Null
    break
  } catch {
    if ((Get-Date) -ge $deadline) { throw "Guest $VmName did not answer PowerShell Direct within 10 minutes: $($_.Exception.Message)" }
    Start-Sleep -Seconds 5
  }
}
& (Join-Path $PSScriptRoot 'install-office.ps1') -VmName $VmName -Root $Root

$session = New-PSSession -VMName $VmName -Credential $cred
try {
  $actual = Invoke-Command -Session $session { (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Office\ClickToRun\Configuration' -ErrorAction SilentlyContinue).VersionToReport }
  if ($actual -ne $WordBuild) { throw "Office installed build $actual, expected $WordBuild. Check scripts/vm/office2016.xml." }

  Invoke-Command -Session $session {
    Get-ScheduledTask -TaskPath '\Microsoft\Office\' -ErrorAction SilentlyContinue |
      Where-Object { $_.TaskName -match 'Update|Automatic' } |
      ForEach-Object { Disable-ScheduledTask -TaskPath $_.TaskPath -TaskName $_.TaskName | Out-Null }
    $cfg = 'HKLM:\SOFTWARE\Microsoft\Office\ClickToRun\Configuration'
    if (Test-Path $cfg) { New-ItemProperty -Path $cfg -Name UpdatesEnabled -Value 0 -PropertyType DWord -Force | Out-Null }
  }

  $check = @'
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, UIAutomationClient, UIAutomationTypes
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class SignInClick { [DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y); [DllImport("user32.dll")] public static extern void mouse_event(uint f,uint x,uint y,uint d,UIntPtr e);
 public static void At(int x,int y){ SetCursorPos(x,y); System.Threading.Thread.Sleep(150); mouse_event(2,0,0,0,UIntPtr.Zero); mouse_event(4,0,0,0,UIntPtr.Zero); } }
"@
$rtf = 'C:\setup\update-e2e-edit.rtf'
Set-Content -LiteralPath $rtf -Value '{\rtf1\ansi\deff0{\fonttbl{\f0 Arial;}}\f0 }' -Encoding ASCII
$exe = Get-ChildItem 'C:\Program Files\Microsoft Office' -Recurse -Filter WINWORD.EXE -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $exe) { throw 'WINWORD.EXE not found' }
$word = Start-Process -FilePath $exe.FullName -ArgumentList '/x', "`"$rtf`"" -PassThru
$A = [System.Windows.Automation.AutomationElement]

function Close-OfficeDialog {
  $wins = $A::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)
  foreach ($w in $wins) {
    $name = $w.Current.Name
    $isOwn = $w.Current.ProcessId -eq $word.Id
    if (-not $isOwn -and $name -notmatch 'Sign in|Activate|Office Account|Microsoft Office|Iniciar|Configurar') { continue }
    if ($isOwn -and $name -match '\.rtf|Document1|Document2|Word$') { continue }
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

$edits = $false
try {
  $deadline = (Get-Date).AddSeconds(45)
  while ((Get-Date) -lt $deadline) {
    if ($word.HasExited) { break }
    Close-OfficeDialog
    if ($word.MainWindowHandle -ne 0) { break }
    Start-Sleep -Milliseconds 400
  }
  Start-Sleep -Milliseconds 2000
  [SignInClick]::At(989, 78)
  Start-Sleep -Milliseconds 800
  $doc = $null
  $docDeadline = (Get-Date).AddSeconds(45)
  while ((Get-Date) -lt $docDeadline -and -not $doc) {
    Close-OfficeDialog
    try {
      $candidate = [Runtime.InteropServices.Marshal]::BindToMoniker($rtf)
      if ($candidate.FullName -eq $rtf) { $doc = $candidate }
    } catch { }
    if (-not $doc) { Start-Sleep -Milliseconds 500 }
  }
  if (-not $doc) { throw 'Word did not open the test document' }
  for ($i = 0; $i -lt 10; $i++) { Close-OfficeDialog; Start-Sleep -Milliseconds 400 }
  $sentence = 'The quick brown fox edits in Word 2016.'
  $doc.Content.Text = $sentence
  $read = $doc.Content.Text.Trim()
  if ($read -ne $sentence) { throw "Read back '$read' after writing '$sentence'" }
  $edits = $true
  $app = $doc.Application
  $doc.Close(0)
  $app.Quit(0)
} catch {
  Write-Output "WORD_EDIT_ERROR $($_.Exception.Message)"
} finally {
  if (Get-Process -Id $word.Id -ErrorAction SilentlyContinue) {
    try {
      $doc = [Runtime.InteropServices.Marshal]::BindToMoniker($rtf)
      if ($doc.FullName -eq $rtf) { $app = $doc.Application; $doc.Close(0); $app.Quit(0) }
    } catch { }
    $quitDeadline = (Get-Date).AddSeconds(10)
    while ((Get-Date) -lt $quitDeadline -and (Get-Process -Id $word.Id -ErrorAction SilentlyContinue)) { Start-Sleep -Milliseconds 300 }
    if (Get-Process -Id $word.Id -ErrorAction SilentlyContinue) { Stop-Process -Id $word.Id -Force -ErrorAction SilentlyContinue }
  }
  Remove-Item -LiteralPath $rtf -Force -ErrorAction SilentlyContinue
}
Write-Output ("WORD_EDIT=" + [int]$edits)
'@
  $wordOut = & (Join-Path $PSScriptRoot 'desk.ps1') -Script $check -VmName $VmName -Root $Root -TimeoutSeconds 180
  $edits = @($wordOut | Where-Object { $_ -match '^WORD_EDIT=1$' }).Count -gt 0

  $trialEnd = Invoke-Command -Session $session {
    $ospp = Get-ChildItem 'C:\Program Files\Microsoft Office' -Recurse -Filter OSPP.VBS -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($ospp) {
      $out = (& cscript.exe //nologo $ospp.FullName /dstatus 2>&1 | Out-String)
      $minutes = [regex]::Match($out, '(?:GRACE|GRACIA)[^\r\n]*?\((\d+)\s+(?:minute|minuto)', 'IgnoreCase')
      if ($minutes.Success) { return (Get-Date).AddMinutes([int]$minutes.Groups[1].Value).ToString('yyyy-MM-dd') }
      $days = [regex]::Match($out, '(?:GRACE|GRACIA)[^\r\n]*?(\d+)\s+(?:day|d[ií]a)', 'IgnoreCase')
      if ($days.Success) { return (Get-Date).AddDays([int]$days.Groups[1].Value).ToString('yyyy-MM-dd') }
    }
    return 'unknown'
  }
  Write-Output "Word build: $actual"
  Write-Output ("Word edits: " + $edits)
  Write-Output "Trial ends: $trialEnd"
  if (-not $edits) { throw "Word 2016 could not edit the test document: $($wordOut -join ' | ')" }
} finally {
  Remove-PSSession $session
}
