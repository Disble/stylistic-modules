# Installs Office 2016 in the test VM with the Office Deployment Tool and copies the hub installer beside it.
# The VM folder, machine name, config and password come from parameters and STYLISTIC_VM_PASSWORD.
param(
  [string]$Config = '',
  [string]$VmName = 'oldword',
  [string]$Root = 'E:\vm'
)
$ErrorActionPreference = 'Stop'
$password = $env:STYLISTIC_VM_PASSWORD
if (-not $password) { throw 'Set STYLISTIC_VM_PASSWORD to the tester account password before running this script.' }
if (-not $Config) { $Config = Join-Path $PSScriptRoot 'office2016.xml' }
$cred = New-Object pscredential('tester', (ConvertTo-SecureString $password -AsPlainText -Force))
$s = New-PSSession -VMName $VmName -Credential $cred
try {
  Invoke-Command -Session $s { New-Item -ItemType Directory -Force C:\setup | Out-Null; 'net: ' + (Test-NetConnection officecdn.microsoft.com -Port 443 -WarningAction SilentlyContinue).TcpTestSucceeded }
  $configName = Split-Path -Leaf $Config
  Copy-Item (Join-Path $Root 'odt-setup.exe'), $Config, (Join-Path $Root 'StylisticHub-Setup-1.12.0.exe') -Destination C:\setup -ToSession $s
  Invoke-Command -Session $s -ArgumentList $configName {
    param($ConfigName)
    $p = Start-Process C:\setup\odt-setup.exe -ArgumentList "/configure C:\setup\$ConfigName" -Wait -PassThru
    "odt exit code: $($p.ExitCode)"
    $exe = Get-ChildItem 'C:\Program Files\Microsoft Office' -Recurse -Filter WINWORD.EXE -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($exe) { "word: $($exe.FullName) $($exe.VersionInfo.FileVersion)" } else { 'word: not installed'; Get-ChildItem C:\setup\log -ErrorAction SilentlyContinue | ForEach-Object { Get-Content $_.FullName -Tail 15 } }
    Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Office\ClickToRun\Configuration' -ErrorAction SilentlyContinue | Select-Object ProductReleaseIds, VersionToReport, CDNBaseUrl | Format-List | Out-String
  }
} finally { Remove-PSSession $s }
