# Builds a throwaway Hyper-V VM from the Windows 10 evaluation ISO, with no interactive setup.
# The VM folder, machine name and password come from parameters and STYLISTIC_VM_PASSWORD.
#Requires -RunAsAdministrator
param(
  [string]$VmName = 'oldword',
  [string]$Root = 'E:\vm'
)
$ErrorActionPreference = 'Stop'
# Turns off the Windows 10 Networks discoverability flyout on the offline image before first logon.
function Disable-NetworkFlyout([string]$WindowsDir) {
  $hive = 'STYLISTIC_SYSTEM_' + [guid]::NewGuid().ToString('N').Substring(0, 8)
  $hiveFile = "$WindowsDir\Windows\System32\config\SYSTEM"
  & reg.exe load "HKLM\$hive" $hiveFile | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Could not load the offline SYSTEM hive from $hiveFile" }
  try {
    $current = [int](Get-ItemProperty -LiteralPath "Registry::HKEY_LOCAL_MACHINE\$hive\Select" -Name Current -ErrorAction Stop).Current
    $set = 'ControlSet{0:D3}' -f $current
    & reg.exe add "HKLM\$hive\$set\Control\Network\NewNetworkWindowOff" /f | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Could not write NewNetworkWindowOff in the offline SYSTEM hive' }
  } finally {
    [gc]::Collect()
    [gc]::WaitForPendingFinalizers()
    & reg.exe unload "HKLM\$hive" | Out-Null
  }
}

. (Join-Path $PSScriptRoot 'credential.ps1')
$password = Get-TesterPassword -VmName $VmName -Root $Root
$iso = Join-Path $Root 'win10-eval.iso'
$vhd = Join-Path $Root "$VmName.vhdx"
$unattendTemplate = Join-Path $PSScriptRoot 'unattend.xml'
$unattend = Join-Path ([System.IO.Path]::GetTempPath()) ("stylistic-unattend-" + [guid]::NewGuid().ToString('N') + '.xml')
try {
  $xml = Get-Content -LiteralPath $unattendTemplate -Raw
  $xml = $xml.Replace('__STYLISTIC_VM_PASSWORD__', [System.Security.SecurityElement]::Escape($password))
  $xml = $xml.Replace('OLDWORD', [System.Security.SecurityElement]::Escape($VmName.ToUpperInvariant()))
  Set-Content -LiteralPath $unattend -Value $xml -Encoding UTF8
  if (Get-VM -Name $VmName -ErrorAction SilentlyContinue) { throw "VM $VmName already exists" }
  $image = Mount-DiskImage -ImagePath $iso -PassThru
  try {
    $src = ($image | Get-Volume).DriveLetter
    $wim = "${src}:\sources\install.wim"
    Get-WindowsImage -ImagePath $wim | ForEach-Object { "image $($_.ImageIndex): $($_.ImageName)" }
    $disk = New-VHD -Path $vhd -SizeBytes 64GB -Dynamic | Mount-VHD -PassThru | Initialize-Disk -PartitionStyle GPT -PassThru
    $efi = New-Partition -DiskNumber $disk.Number -Size 200MB -GptType '{c12a7328-f81f-11d2-ba4b-00a0c93ec93b}' -AssignDriveLetter
    Format-Volume -Partition $efi -FileSystem FAT32 -NewFileSystemLabel System -Confirm:$false | Out-Null
    New-Partition -DiskNumber $disk.Number -Size 16MB -GptType '{e3c9e316-0b5c-4db8-817d-f92df00215ae}' | Out-Null
    $win = New-Partition -DiskNumber $disk.Number -UseMaximumSize -AssignDriveLetter
    Format-Volume -Partition $win -FileSystem NTFS -NewFileSystemLabel Windows -Confirm:$false | Out-Null
    $w = "$($win.DriveLetter):"; $s = "$($efi.DriveLetter):"
    Expand-WindowsImage -ImagePath $wim -Index 1 -ApplyPath "$w\" | Out-Null
    New-Item -ItemType Directory -Force "$w\Windows\Panther" | Out-Null
    Copy-Item -LiteralPath $unattend -Destination "$w\Windows\Panther\unattend.xml"
    Disable-NetworkFlyout $w
    & "$w\Windows\System32\bcdboot.exe" "$w\Windows" /s $s /f UEFI | Out-Host
    Dismount-VHD -Path $vhd
  } finally { Dismount-DiskImage -ImagePath $iso | Out-Null }
  New-VM -Name $VmName -Generation 2 -MemoryStartupBytes 6GB -VHDPath $vhd -SwitchName 'Default Switch' | Out-Null
  Set-VM -Name $VmName -ProcessorCount 4 -AutomaticCheckpointsEnabled $false -StaticMemory
  Enable-VMIntegrationService -VMName $VmName -Name 'Guest Service Interface'
  Start-VM -Name $VmName
  "started $VmName"
} finally {
  if (Test-Path -LiteralPath $unattend) { Remove-Item -LiteralPath $unattend -Force }
}
