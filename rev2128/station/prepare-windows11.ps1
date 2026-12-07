# eKMS Rev21.28 Windows 11 station preparation candidate.
# Run locally as the designated station user, not elevated. No downloads, uploads,
# registry edits, firewall changes, antivirus exclusions or security disabling.
[CmdletBinding(SupportsShouldProcess)]
param([switch]$Create)
$ErrorActionPreference = 'Stop'
$os = Get-CimInstance Win32_OperatingSystem
if ([int]$os.BuildNumber -lt 22000 -or $os.ProductType -ne 1) { throw 'Windows 11 workstation required.' }
# Verify local fixed volume encryption. Fail closed when status cannot be checked.
$base = [Environment]::GetFolderPath('LocalApplicationData')
$drive = [IO.Path]::GetPathRoot($base).TrimEnd('\')
$volume = Get-BitLockerVolume -MountPoint $drive -ErrorAction Stop
if ($volume.ProtectionStatus -ne 'On' -or $volume.VolumeStatus -ne 'FullyEncrypted') { throw 'Local volume encryption is not confirmed. No folders created.' }
$root = Join-Path $base 'eKMS-Intake'
# No inherited cloud-sync paths, no reparse points along the root.
$cursor = Get-Item -LiteralPath $base
while ($null -ne $cursor) {
    if (($cursor.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Linked intake path not accepted.' }
    $cursor = $cursor.Parent
}
if (Test-Path -LiteralPath $root) { throw 'Intake root already exists. Review its permissions manually; this script will not modify it.' }
$identity = [Security.Principal.WindowsIdentity]::GetCurrent().User
$system = [Security.Principal.SecurityIdentifier]::new('S-1-5-18')
$admins = [Security.Principal.SecurityIdentifier]::new('S-1-5-32-544')
$acl = [Security.AccessControl.DirectorySecurity]::new()
$acl.SetAccessRuleProtection($true,$false)
$acl.SetOwner($identity)
foreach ($sid in @($identity,$system,$admins)) {
    $rule = [Security.AccessControl.FileSystemAccessRule]::new($sid,'FullControl','ContainerInherit, ObjectInherit','None','Allow')
    $acl.AddAccessRule($rule)
}
if (-not $Create) { Write-Output 'Preflight passed. No folders created. Use -Create after local review.'; return }
if ($PSCmdlet.ShouldProcess($root,'Create restricted eKMS intake folders')) {
    # Create an empty folder and immediately restrict access before any files exist.
    New-Item -ItemType Directory -Path $root -ErrorAction Stop | Out-Null
    Set-Acl -LiteralPath $root -AclObject $acl
    $verified = Get-Acl -LiteralPath $root
    if (-not $verified.AreAccessRulesProtected) { throw 'ACL verification failed; do not use the folder.' }
    $allowed = @($identity.Value,$system.Value,$admins.Value)
    foreach ($entry in $verified.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])) {
        if ($entry.AccessControlType -eq 'Allow' -and $entry.IdentityReference.Value -notin $allowed) { throw 'Unexpected folder access; do not use the folder.' }
    }
    foreach ($name in @('Brother','Plustek','Kumon','StationKeys','Challenges','ScanResults')) {
        New-Item -ItemType Directory -Path (Join-Path $root $name) -ErrorAction Stop | Out-Null
    }
    Write-Output 'Restricted intake folders created. No documents processed. Station not operationally accepted.'
}
