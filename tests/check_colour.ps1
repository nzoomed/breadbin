# Check that colour RAM matches the level's colour map at the shown position.
# Runs the autopilot build, stops it at several points and compares every cell of the rows the engine keeps (23 x 40).
#   .\tests\check_colour.ps1 [-Samples 6]
param([int]$Samples = 6)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
& "$root\build.ps1" -Auto -Debug | Out-Null
if ($LASTEXITCODE) { throw 'the build failed' }
$map = @{}
foreach ($l in Get-Content "$root\build\engine.lbl") { $p = $l.Split(' '); if ($p.Count -ge 3) { $map[$p[2].TrimStart('.')] = [Convert]::ToInt32($p[1], 16) } }
$tmp = Join-Path $root 'build\check'
New-Item -ItemType Directory -Force $tmp | Out-Null
$vice = Get-ChildItem "$root\tools\vice" -Recurse -Filter x64sc.exe | Select-Object -First 1
$p = Start-Process $vice.FullName -PassThru -WindowStyle Minimized -ArgumentList @(
    '-default', '-pal', '-warp', '-sounddev', 'dummy', '-autostartprgmode', '1',
    '-autostart', "`"$root\build\engine.prg`"", '-remotemonitor', '-remotemonitoraddress', 'ip4://127.0.0.1:6510')

# Save a memory range to a file via the monitor; returns the bytes (without the load address)
function Save-Mem($w, $s, $name, [int]$from, [int]$to) {
    $f = Join-Path $tmp $name
    Remove-Item $f -ErrorAction SilentlyContinue
    $w.WriteLine(('bsave "{0}" 0 {1:x4} {2:x4}' -f ($f -replace '\\', '/'), $from, $to))
    $buf = New-Object byte[] 4096; $said = ''
    for ($i = 0; $i -lt 100; $i++) {
        Start-Sleep -Milliseconds 100
        while ($s.DataAvailable) { $n = $s.Read($buf, 0, $buf.Length); $said += [Text.Encoding]::ASCII.GetString($buf, 0, $n) }
        if ((Test-Path $f) -and (Get-Item $f).Length -eq ($to - $from + 1)) { break }
    }
    if (-not (Test-Path $f)) { throw "monitor did not save $name. It said: $said" }
    return [IO.File]::ReadAllBytes($f)
}

$bad = 0
try {
    Start-Sleep 5
    for ($k = 0; $k -lt $Samples; $k++) {
        Start-Sleep 3
        $c = New-Object System.Net.Sockets.TcpClient('127.0.0.1', 6510)
        $w = New-Object System.IO.StreamWriter($c.GetStream()); $w.AutoFlush = $true
        $zp = Save-Mem $w $c.GetStream() 'zp.bin' 0 0xff
        $cx = $zp[$map['cx']]; $cxs = $zp[$map['cxs']]; $cy = $zp[$map['cy']]; $pend = $zp[$map['colour_pending']]
        # a respawn redraws the whole screen over more than a frame (camera_reset): the camera
        # is already in its new place while colour RAM is being written, so that counts as pending
        $rs = Save-Mem $w $c.GetStream() 'reset.bin' $map['dbg_inreset'] $map['dbg_inreset']
        $cr = Save-Mem $w $c.GetStream() 'camreset.bin' $map['cam_reset'] $map['cam_reset']
        if ($rs[0] -or $cr[0]) { $pend = 'respawn' }
        $col = Save-Mem $w $c.GetStream() 'col.bin' 0xd800 0xdbe7
        $ch = (Save-Mem $w $c.GetStream() 'colmap.bin' $map['colmap_hi'] $map['colmap_hi'])[0] * 256
        $cmap = Save-Mem $w $c.GetStream() 'cmap.bin' $ch ($ch + 5199)
        $w.WriteLine('x'); $c.Close()
        $wrong = 0; $where = @()
        for ($r = 0; $r -lt 23; $r++) {
            for ($cc = 0; $cc -lt 40; $cc++) {
                $got = $col[$r * 40 + $cc] -band 15; $exp = $cmap[($cy + $r) * 104 + $cxs + $cc] -band 15   # (the colour strip: map column c in place c & 63, 0-39 again in 64-103)
                if ($got -ne $exp) { $wrong++; if ($where.Count -lt 8) { $where += "r$r c$cc got $got want $exp" } }
            }
        }
        "sample {0}: cx={1,3} cy={2,2} colour_pending={3}  wrong cells: {4}" -f $k, $cx, $cy, $pend, $wrong
        if ($wrong -and -not $pend) { "   " + ($where -join '; ') }
        if ($wrong -and -not $pend) { $bad++ }
    }
} finally { if (-not $p.HasExited) { $p.Kill() } }
if ($bad) { "FAIL: $bad sample(s) with wrong colours"; exit 1 } else { "OK: colour RAM matches the map" }
