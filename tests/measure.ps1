# Run the autopilot debug build in VICE (warp speed) and report the frame counters.
#   .\tests\measure.ps1 [-Seconds 25] [-Ntsc] [-Level build\measure-long.bin] [-Shoot]
param([int]$Seconds = 25, [switch]$Ntsc, [string]$Level, [switch]$Shoot)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
# -Level: a level block made by the editor instead of the test level (editor_roundtrip.ps1
# writes build\measure-long.bin: 300 tiles, 48 flyers spread out; and measure-crowd.bin:
# the same with 16 of them on the right end's screen, where the autopilot ends up)
# -Shoot: shooting on (the autopilot fires 8 frames in 16, and jumps with up)
$b = @{ Auto = $true; Debug = $true; Shoot = $Shoot }
if ($Level) { $b.LevelBin = $Level }
& "$root\build.ps1" @b
if ($LASTEXITCODE) { throw 'the build failed' }
if ($LASTEXITCODE) { exit 1 }

$addr = (Select-String -Path "$root\build\engine.lbl" -Pattern '\.dbg_frames$').Line.Split(' ')[1]
$start = [Convert]::ToInt32($addr, 16)
$camx = [Convert]::ToInt32((Select-String -Path "$root\build\engine.lbl" -Pattern '\.camx$').Line.Split(' ')[1], 16)
$vice = Get-ChildItem "$root\tools\vice" -Recurse -Filter x64sc.exe | Select-Object -First 1
$p = Start-Process $vice.FullName -PassThru -WindowStyle Minimized -ArgumentList @(
    '-default', $(if ($Ntsc) { '-ntsc' } else { '-pal' }), '-warp', '-sounddev', 'dummy', '-autostartprgmode', '1',
    '-autostart', "`"$root\build\engine.prg`"",
    '-remotemonitor', '-remotemonitoraddress', 'ip4://127.0.0.1:6510')
try {
    Start-Sleep $Seconds
    $c = New-Object System.Net.Sockets.TcpClient('127.0.0.1', 6510)
    $s = $c.GetStream()
    $w = New-Object System.IO.StreamWriter($s); $w.AutoFlush = $true
    $w.WriteLine(('m ${0:x4} ${1:x4}' -f $start, ($start + 19)))
    Start-Sleep 1
    $buf = New-Object byte[] 4096
    $text = [Text.Encoding]::ASCII.GetString($buf, 0, $s.Read($buf, 0, 4096))
    $w.WriteLine(('m ${0:x4} ${1:x4}' -f $camx, ($camx + 1)))   # camx: where the camera has got to
    Start-Sleep 1
    $text += [Text.Encoding]::ASCII.GetString($buf, 0, $s.Read($buf, 0, 4096))
    $w.WriteLine('quit'); $c.Close()
} finally {
    Start-Sleep 1
    if (-not $p.HasExited) { $p.Kill() }
}
# the monitor prints 16 bytes per line: collect the hex bytes from every line
$hex = @()
foreach ($m in ([regex]'>C:[0-9a-fA-F]{4}((?:\s+[0-9a-fA-F]{2})+)').Matches($text)) {
    $hex += $m.Groups[1].Value.Trim() -split '\s+' | ForEach-Object { [Convert]::ToInt32($_, 16) }
}
if ($hex.Count -lt 20) { "Could not read the monitor output:"; $text; exit 1 }
$frames = $hex[0] + 256 * $hex[1]; $missed = $hex[2] + 256 * $hex[3]; $waits = $hex[4] + 256 * $hex[5]
$resets = $hex[6] + 256 * $hex[7]
"frames run:          $frames  (wraps at 65536)"
"frames missed:       $missed"
"camera wait frames:  $waits"
"  wait reasons:      diagonal remainder $($hex[8] + 256 * $hex[9]), prep unfinished $($hex[10] + 256 * $hex[11]), prepared the wrong step $($hex[12] + 256 * $hex[13])"
"respawns:            $resets  (each one redraws the whole screen; frames missed doing that are not counted above)"
$tmax = $hex[14] + 256 * $hex[15]; $drops = $hex[16] + 256 * $hex[17]
"logic time (max):    $tmax raster lines after the flip (one frame = $(if ($Ntsc) { 263 } else { 312 }))"
"sprites dropped:     $drops"
"up moves late:      $($hex[18] + 256 * $hex[19])  (any coarse step: frames whose last colour RAM row came after the beam read it)"
if ($hex.Count -ge 22) { "camera at:           column $([math]::Floor(($hex[20] + 256 * $hex[21]) / 8)) of the map (characters)" }
