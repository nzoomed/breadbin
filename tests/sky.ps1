# sky.ps1 - a second background colour above a row of the map (src/sky.inc), in VICE, PAL and
# NTSC: the test level with that row put at several heights of the screen (sky_camy: the engine works the
# colours out again; a level never moves its row). On screenshots the
# colour must change within the row (its lines 1 to 6), on every column that shows background,
# with the player standing still. Then a band below it (LF_BAND_*), by where the beam is at its changes.
# Run build.ps1 first.
#   .\tests\sky.ps1 [-ShowLines]
param([int]$Port = 6525, [switch]$ShowLines)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$build = Join-Path $root 'build'
. (Join-Path $PSScriptRoot 'vicemon.ps1')
Add-Type -AssemblyName System.Drawing
$lbl = @{}
foreach ($l in Get-Content (Join-Path $build 'engine.lbl')) {
    $q = $l.Split(' '); if ($q.Count -ge 3) { $lbl[$q[2].TrimStart('.')] = [Convert]::ToInt32($q[1], 16) }
}
$lvAt = 2 + $lbl['level_file'] - 0x801
$fail = 0
function Check([string]$what, [bool]$ok) { if ($ok) { "  ok    $what" } else { "  FAIL  $what"; $script:fail++ } }

# Memory written while VICE stays stopped
function Put($vm, [int]$addr, [byte[]]$bytes) {
    $end = $addr + $bytes.Length - 1
    $null = Send-Cmd $vm 0x02 ([byte[]](0, ($addr -band 255), ($addr -shr 8), ($end -band 255), ($end -shr 8), 0, 0, 0) + $bytes)
}
# The registers' numbers by name, with the beam's line and cycle (LIN, CYC); and their values
function Get-RegIds($vm) {
    $r = Send-Cmd $vm 0x83 ([byte[]](0)); $o = 2; $t = @{}
    for ($i = [BitConverter]::ToUInt16($r, 0); $i -gt 0; $i--) {
        $t[[Text.Encoding]::ASCII.GetString($r, $o + 4, $r[$o + 3])] = [int]$r[$o + 1]; $o += $r[$o] + 1
    }
    return $t
}
function Get-Regs($vm) {
    $r = Send-Cmd $vm 0x31 ([byte[]](0)); $o = 2; $t = @{}
    for ($i = [BitConverter]::ToUInt16($r, 0); $i -gt 0; $i--) { $t[[int]$r[$o + 1]] = [BitConverter]::ToUInt16($r, $o + 2); $o += $r[$o] + 1 }
    return $t
}

# (a screenshot is the 320 x 200 pixels from raster line 51)
# The raster lines (first and last, over the columns) where the colour at the top ends
function Change-Lines([string]$png, [int]$first) {
    $bmp = New-Object Drawing.Bitmap $png
    try {
        $left = [int](($bmp.Width - 320) / 2) + 12; $lo = 999; $hi = 0
        for ($x = $left; $x -lt $left + 296; $x += 8) {
            for ($y = 56 - $first; $y -lt 228 - $first; $y++) {
                if ($bmp.GetPixel($x, $y - 1).ToArgb() -eq $script:skyRgb -and $bmp.GetPixel($x, $y).ToArgb() -eq $script:bgRgb) {
                    $lo = [math]::Min($lo, $y + $first); $hi = [math]::Max($hi, $y + $first)
                }
            }
        }
        return $lo, $hi
    } finally { $bmp.Dispose() }
}

foreach ($m in @(@('PAL', 51), @('NTSC', 51))) {
    $b = [IO.File]::ReadAllBytes((Join-Path $build 'engine.prg'))
    $b[$lvAt + 44] = $b[$lvAt + 44] -bor 1                        # LF_FLAGS: play at once, no title
    $b[$lvAt + 82] = 1; $b[$lvAt + 83] = 2                        # LF_SKY_ROW, LF_SKY_COL: red
    $f = Join-Path $build 'test-sky.prg'; [IO.File]::WriteAllBytes($f, $b)
    $vm = Start-ViceMon "-$($m[0].ToLower()) -autostartprgmode 1 -autostart `"$f`"" $Port
    try {
        if (-not (Stop-At $vm $lbl['game_logic'] 60)) { throw 'the game did not start' }
        Resume-Vice $vm; Wait-Frames $vm 60
        $shot = Join-Path $build 'sky.png'
        $cam = Get-Mem $vm $lbl['camy'] 2; $camy = $cam[0] + 256 * $cam[1]
        # the two colours, as VICE draws them: a row above the screen, then one below it
        $rgb = foreach ($row in 49, 1) {
            Set-Mem $vm ($lbl['level_data'] + 82) ([byte[]]($row)); Set-Mem $vm ($lbl['sky_camy'] + 1) ([byte[]](255)); Wait-Frames $vm 10; Save-Shot $vm $shot
            $bmp = New-Object Drawing.Bitmap $shot; $n = @{}
            for ($x = 16; $x -lt 304; $x += 4) { $c = $bmp.GetPixel($x, 60 - $m[1]).ToArgb(); $n[$c]++ }
            $bmp.Dispose(); ($n.GetEnumerator() | Sort-Object Value -Descending)[0].Key
        }
        $skyRgb, $bgRgb = $rgb
        Check "$($m[0]): a row below the screen gives the upper colour, one above it the lower" ($skyRgb -ne $bgRgb)
        $bad = 0; $seen = 0; $offs = @()
        $r0 = [math]::Ceiling($camy / 8) + 1
        for ($row = $r0; $row -lt $r0 + 18; $row++) {
            # (no life lost to the enemy that comes by: the redraw after it would show the last row's colours)
            Set-Mem $vm $lbl['invul'] ([byte[]](200))
            Set-Mem $vm ($lbl['level_data'] + 82) ([byte[]]($row)); Set-Mem $vm ($lbl['sky_camy'] + 1) ([byte[]](255)); Wait-Frames $vm 6
            foreach ($k in 1..2) {
                Save-Shot $vm $shot
                $lo, $hi = Change-Lines $shot $m[1]
                if ($lo -eq 999) { continue }
                $seen++; $base = 55 + $row * 8 - $camy; $offs += ($lo - $base), ($hi - $base)
                if ($lo -lt $base + 1 -or $hi -gt $base + 6) { $bad++ }
            }
        }
        if ($ShowLines) { "        lines of the row: $($offs -join ' ')" }
        $s = $offs | Measure-Object -Minimum -Maximum
        Check "$($m[0]): the colour changes in lines $($s.Minimum) to $($s.Maximum) of the row ($seen screens, $bad wrong)" ($seen -ge 12 -and -not $bad)
        # a band further down (LF_BAND_*): where the beam is when its colours are written. A bad line
        # right after the row's last line would hold the write up for a whole line, so it must come
        # well before that: within a line of where it should be
        $null = Stop-At $vm $lbl['game_logic']
        $l0 = $lbl['level_data']
        Put $vm $lbl['sky_band'] 1
        $nmi = $lbl['sky_nmi']; $code = Get-Mem $vm $nmi 40 -Hold
        $sta = $nmi + (0..37 | Where-Object { $code[$_] -eq 0x8d -and $code[$_ + 1] -eq 0x21 -and $code[$_ + 2] -eq 0xd0 })[0]
        $ids = Get-RegIds $vm
        $bad = 0; $seen = 0; $offs = @()
        foreach ($line in 2, 5) {
            foreach ($row in ($r0 + 2)..($r0 + 5)) {
                Put $vm ($l0 + 82) $row
                Put $vm ($l0 + 88) ([byte[]](($row + 4), $line, ($row + 7), 4))
                Put $vm ($lbl['sky_camy'] + 1) 255
                Put $vm $lbl['invul'] 200
                foreach ($i in 1..3) { $null = Stop-At $vm $lbl['game_logic'] }
                for ($i = 0; $i -lt 18; $i++) {
                    if (-not (Stop-At $vm $sta)) { throw 'the colour did not change' }
                    $r = Get-Regs $vm
                    $k = $r[$ids['X']]
                    if ($k -eq 0) { continue }
                    $want = 55 + 8 * $(if ($k -eq 1) { $row + 4 } else { $row + 7 }) - $camy + $(if ($k -eq 1) { $line } else { 3 })
                    $off = $r[$ids['LIN']] + $r[$ids['CYC']] / 65 - $want
                    $seen++; $offs += $off
                    if ($off -lt -0.2 -or $off -gt 1.8) { $bad++ }
                }
            }
        }
        $s = $offs | Measure-Object -Minimum -Maximum
        Check ("$($m[0]): a band's colours change {0:n1} to {1:n1} lines from the start of their line ($seen changes, $bad wrong)" -f $s.Minimum, $s.Maximum) ($seen -ge 60 -and -not $bad)
    } finally { Stop-ViceMon $vm }
}
if ($fail) { "FAILED: $fail"; exit 1 }
'ALL PASSED'
