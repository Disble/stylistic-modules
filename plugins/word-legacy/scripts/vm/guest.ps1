# Runs a script block text inside the test VM as the tester user (PowerShell Direct).
# The VM folder, machine name and password come from parameters and STYLISTIC_VM_PASSWORD.
param(
  [Parameter(Mandatory)][string]$Command,
  [string]$VmName = 'oldword'
)
$ErrorActionPreference = 'Stop'
$password = $env:STYLISTIC_VM_PASSWORD
if (-not $password) { throw 'Set STYLISTIC_VM_PASSWORD to the tester account password before running this script.' }
$cred = New-Object pscredential('tester', (ConvertTo-SecureString $password -AsPlainText -Force))
Invoke-Command -VMName $VmName -Credential $cred -ScriptBlock ([scriptblock]::Create($Command)) -ErrorAction Stop
