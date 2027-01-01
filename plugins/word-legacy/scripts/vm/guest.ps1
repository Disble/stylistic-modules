# Runs a script block text inside the test VM as the tester user (PowerShell Direct).
# The VM folder, machine name and password come from parameters and STYLISTIC_VM_PASSWORD or the saved credential file.
param(
  [Parameter(Mandatory)][string]$Command,
  [string]$VmName = 'oldword',
  [string]$Root = 'E:\vm'
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'credential.ps1')
$cred = Get-TesterCredential -VmName $VmName -Root $Root
Invoke-Command -VMName $VmName -Credential $cred -ScriptBlock ([scriptblock]::Create($Command)) -ErrorAction Stop
