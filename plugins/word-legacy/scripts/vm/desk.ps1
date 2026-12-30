# Runs a PowerShell script text in the tester's interactive desktop inside the VM and returns what it printed.
# With -Shot, also saves a screenshot of that desktop to <Root>\shots\<Shot>.png.
param(
  [string]$Script = '',
  [string]$Shot,
  [int]$TimeoutSeconds = 120,
  [string]$VmName = 'oldword',
  [string]$Root = 'E:\vm'
)
$ErrorActionPreference = 'Stop'
$password = $env:STYLISTIC_VM_PASSWORD
if (-not $password) { throw 'Set STYLISTIC_VM_PASSWORD to the tester account password before running this script.' }
$cred = New-Object pscredential('tester', (ConvertTo-SecureString $password -AsPlainText -Force))
$s = New-PSSession -VMName $VmName -Credential $cred
try {
  $shotCode = if ($Shot) { @'

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$bmp = New-Object System.Drawing.Bitmap($b.Width, $b.Height)
[System.Drawing.Graphics]::FromImage($bmp).CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
$bmp.Save('C:\setup\shot.png')
'@ } else { '' }
  $job = "try {`n$Script`n} catch { 'ERROR: ' + `$_.Exception.Message }`n$shotCode"
  Invoke-Command -Session $s -ArgumentList $job, $TimeoutSeconds {
    param($job, $timeout)
    $ErrorActionPreference = 'Continue'
    Remove-Item C:\setup\job.out, C:\setup\job.done, C:\setup\shot.png -ErrorAction SilentlyContinue
    Set-Content C:\setup\job.ps1 $job -Encoding UTF8
    Set-Content C:\setup\run.cmd "powershell -NoProfile -ExecutionPolicy Bypass -File C:\setup\job.ps1 > C:\setup\job.out 2>&1`r`necho done > C:\setup\job.done" -Encoding ASCII
    Set-Content C:\setup\run.vbs 'CreateObject("WScript.Shell").Run "cmd /c C:\setup\run.cmd", 0, True' -Encoding ASCII
    schtasks /create /f /tn deskjob /tr "wscript C:\setup\run.vbs" /sc once /st 00:00 /ru tester /it /rl highest 2>&1 | Out-Null
    schtasks /run /tn deskjob 2>&1 | Out-Null
    $d = (Get-Date).AddSeconds($timeout)
    while ((Get-Date) -lt $d -and -not (Test-Path C:\setup\job.done)) { Start-Sleep -Milliseconds 500 }
    if (-not (Test-Path C:\setup\job.done)) { 'TIMEOUT waiting for the desktop job' }
    if (Test-Path C:\setup\job.out) { Get-Content C:\setup\job.out }
  }
  if ($Shot) {
    $shots = Join-Path $Root 'shots'
    New-Item -ItemType Directory -Force $shots | Out-Null
    Copy-Item -FromSession $s C:\setup\shot.png (Join-Path $shots "$Shot.png")
  }
} finally { Remove-PSSession $s }
