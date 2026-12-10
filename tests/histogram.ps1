# Run the autopilot debug build and print when the game logic finished each
# frame (raster lines after the flip), split into frames with and without
# colour RAM work. A frame has 312 lines (NTSC: 263); the logic must end before the next
# flip, and screen preparation gets what is left.
#   .\tests\histogram.ps1 [-Seconds 25] [-Ntsc] [-Level build\measure-long.bin]
param([int]$Seconds = 25, [switch]$Ntsc, [string]$Level)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
# -Level: a level block made by the editor instead of the test level (editor_roundtrip.ps1
# writes build\measure-long.bin: 300 tiles, 48 flyers spread out; and measure-crowd.bin:
# the same with 16 of them on the right end's screen, where the autopilot ends up)
if ($Level) { & "$root\build.ps1" -Auto -Debug -LevelBin $Level } else { & "$root\build.ps1" -Auto -Debug }
if ($LASTEXITCODE) { exit 1 }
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
    $w.WriteLine('m $cf40 $cfdf')
    $text = ''; $buf = New-Object byte[] 8192
    for ($i = 0; $i -lt 20; $i++) {
        Start-Sleep -Milliseconds 200
        while ($s.DataAvailable) { $n = $s.Read($buf, 0, $buf.Length); $text += [Text.Encoding]::ASCII.GetString($buf, 0, $n) }
        if ($text -match 'C:cfd0') { break }
    }
    $w.WriteLine('quit'); $c.Close()
} finally {
    Start-Sleep 1
    if (-not $p.HasExited) { $p.Kill() }
}
$hex = @()
foreach ($m in ([regex]'>C:[0-9a-fA-F]{4}((?:\s+[0-9a-fA-F]{2})+)').Matches($text)) {
    $hex += $m.Groups[1].Value.Trim() -split '\s+' | Select-Object -First 16 | ForEach-Object { [Convert]::ToInt32($_, 16) }
}
if ($hex.Count -lt 160) { "Could not read the monitor output:"; $text; exit 1 }
"lines after flip   no colour work   colour work"
for ($b = 0; $b -lt 40; $b++) {
    $a = $hex[$b * 2] + 256 * $hex[$b * 2 + 1]; $k = $hex[80 + $b * 2] + 256 * $hex[81 + $b * 2]
    if ($a -or $k) {
        $label = if ($b -eq 39) { 'overran' } else { '{0,3}-{1,3}' -f ($b * 8), ($b * 8 + 7) }
        '{0,-18} {1,14} {2,13}' -f $label, $a, $k
    }
}
