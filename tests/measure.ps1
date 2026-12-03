# Run the autopilot debug build in VICE (warp speed) and report the frame counters.
#   .\tests\measure.ps1 [-Seconds 25]
param([int]$Seconds = 25)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
& "$root\build.ps1" -Auto -Debug
if ($LASTEXITCODE) { exit 1 }

$addr = (Select-String -Path "$root\build\engine.lbl" -Pattern '\.dbg_frames$').Line.Split(' ')[1]
$start = [Convert]::ToInt32($addr, 16)
$vice = Get-ChildItem "$root\tools\vice" -Recurse -Filter x64sc.exe | Select-Object -First 1
$p = Start-Process $vice.FullName -PassThru -WindowStyle Minimized -ArgumentList @(
    '-default', '-pal', '-warp', '-sounddev', 'dummy', '-autostartprgmode', '1',
    '-autostart', "`"$root\build\engine.prg`"",
    '-remotemonitor', '-remotemonitoraddress', 'ip4://127.0.0.1:6510')
try {
    Start-Sleep $Seconds
    $c = New-Object System.Net.Sockets.TcpClient('127.0.0.1', 6510)
    $s = $c.GetStream()
    $w = New-Object System.IO.StreamWriter($s); $w.AutoFlush = $true
    $w.WriteLine(('m ${0:x4} ${1:x4}' -f $start, ($start + 7)))
    Start-Sleep 1
    $buf = New-Object byte[] 4096
    $text = [Text.Encoding]::ASCII.GetString($buf, 0, $s.Read($buf, 0, 4096))
    $w.WriteLine('quit'); $c.Close()
} finally {
    Start-Sleep 1
    if (-not $p.HasExited) { $p.Kill() }
}
$m = ([regex]'>C:[0-9a-fA-F]{4}\s+((?:[0-9a-fA-F]{2}\s+){8})').Match($text)
if (-not $m.Success) { "Could not read the monitor output:"; $text; exit 1 }
$hex = $m.Groups[1].Value.Trim() -split '\s+' | ForEach-Object { [Convert]::ToInt32($_, 16) }
$frames = $hex[0] + 256 * $hex[1]; $missed = $hex[2] + 256 * $hex[3]; $waits = $hex[4] + 256 * $hex[5]
$resets = $hex[6] + 256 * $hex[7]
"frames run:          $frames  (wraps at 65536)"
"frames missed:       $missed"
"camera wait frames:  $waits"
"respawns:            $resets  (each one redraws the screen and costs a frame)"
