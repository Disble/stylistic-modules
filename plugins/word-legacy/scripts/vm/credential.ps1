# Tester password lookup shared by the VM scripts. The password is never printed or stored in the repository.
# STYLISTIC_VM_PASSWORD wins; otherwise new-vm.ps1 saved it with Export-Clixml (DPAPI) as <Root>\<VmName>.credential.xml.

# Reads the tester password from the environment or the DPAPI user file.
function Get-TesterPassword {
  param([string]$VmName = 'oldword', [string]$Root = 'E:\vm')
  if ($env:STYLISTIC_VM_PASSWORD) { return $env:STYLISTIC_VM_PASSWORD }
  $file = Join-Path $Root "$VmName.credential.xml"
  if (-not (Test-Path -LiteralPath $file)) {
    throw "No password for VM ${VmName}: set STYLISTIC_VM_PASSWORD or create the VM with new-vm.ps1 ($file missing)."
  }
  $saved = Import-Clixml -LiteralPath $file
  return $saved.GetNetworkCredential().Password
}

# Makes a random password with upper, lower, digit and symbol characters.
function New-TesterPassword {
  $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#%'
  do {
    $bytes = New-Object byte[] 24
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    $chars = for ($i = 0; $i -lt $bytes.Length; $i++) {
      $index = ([int]$bytes[$i]) % $alphabet.Length
      $alphabet[$index]
    }
    $password = -join $chars
  } while ($password -notmatch '[A-Z]' -or $password -notmatch '[a-z]' -or $password -notmatch '\d' -or $password -notmatch '[^A-Za-z0-9]')
  return $password
}

# Generates and saves a DPAPI credential file when the environment has no password; returns the plain password.
function Initialize-TesterPassword {
  param([string]$VmName = 'oldword', [string]$Root = 'E:\vm')
  if ($env:STYLISTIC_VM_PASSWORD) { return $env:STYLISTIC_VM_PASSWORD }
  $file = Join-Path $Root "$VmName.credential.xml"
  if (Test-Path -LiteralPath $file) {
    $saved = Import-Clixml -LiteralPath $file
    return $saved.GetNetworkCredential().Password
  }
  if (-not (Test-Path -LiteralPath $Root)) { throw "Root folder $Root does not exist." }
  $password = New-TesterPassword
  $secure = ConvertTo-SecureString $password -AsPlainText -Force
  $cred = New-Object System.Management.Automation.PSCredential('tester', $secure)
  $cred | Export-Clixml -LiteralPath $file
  return $password
}

# A tester PSCredential for New-PSSession, from the environment or the saved file.
function Get-TesterCredential {
  param([string]$VmName = 'oldword', [string]$Root = 'E:\vm')
  $password = Get-TesterPassword -VmName $VmName -Root $Root
  New-Object System.Management.Automation.PSCredential('tester', (ConvertTo-SecureString $password -AsPlainText -Force))
}
