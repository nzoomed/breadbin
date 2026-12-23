# through.ps1 - Sundown Gulch's disk in VICE, from the title picture to THE END: every level is loaded from the disk by the one
# before it (not over the tune), starts where it should, starts there again after a game over and a continue, and its way out (the gang beaten, the key in hand) goes on to the next. After the
# last: THE END, then the title with level 1 loaded again. Run build.ps1 and games\sundown-gulch\make.ps1 first.
#   .\tests\through.ps1 [-From 1] [-To 16]    (after level 1, on from level From; several can run at once, each with its own -Port)
param([int]$Port = 6529, [int]$From = 1, [int]$To = 99)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$out = Join-Path $root 'build\sundown-gulch'
. (Join-Path $PSScriptRoot 'vicemon.ps1')

function Read-Labels([string]$file) {
    $t = @{}
    foreach ($l in Get-Content $file) { $q = $l.Split(' '); if ($q.Count -ge 3) { $t[$q[2].TrimStart('.')] = [Convert]::ToInt32($q[1], 16) } }
    return $t
}
$lbl = Read-Labels (Join-Path $root 'build\engine.lbl')
$pv = Read-Labels (Join-Path $root 'build\picview.lbl')            # the title picture's viewer
$fail = 0
function Check([string]$what, [bool]$ok) {
    if ($ok) { "  ok    $what" } else { "  FAIL  $what"; $script:fail++ }
}
# Frame by frame (as in shoot.ps1): VICE stops at each frame's game logic, and
# the joystick input it read is replaced (bits: 1 up = jump, 4 left, 8 right, 16 fire)
function Put($vm, [int]$addr, [byte[]]$bytes) {
    $end = $addr + $bytes.Length - 1
    $null = Send-Cmd $vm 0x02 ([byte[]](0, ($addr -band 255), ($addr -shr 8), ($end -band 255), ($end -shr 8), 0, 0, 0) + $bytes)
}
function Hold($vm, [int]$bits, [int]$frames) {
    for ($i = 0; $i -lt $frames; $i++) {
        if (-not (Stop-At $vm $lbl['game_logic'])) { throw 'the game did not reach its logic' }
        Put $vm $lbl['joy'] ([byte[]]((-bnot $bits) -band 255))
    }
}
function Get-B($vm, [string]$n) { return (Get-Mem $vm $lbl[$n] 1 -Hold)[0] }

$p = (Get-Content -Raw (Join-Path $root 'games\sundown-gulch\sundown-gulch.c64proj') | ConvertFrom-Json).project
$last = $p.levels.Count
$tune = 0x600                                                     # (its code and notes; its variables come after)
$vm = Start-ViceMon "-warp +drive8truedrive -trapdevice8 -busdevice8 -autostart `"$(Join-Path $out 'sundown-gulch.d64')`"" $Port
try {
    if (-not (Stop-At $vm $pv['pv_fire'] 60)) { throw 'the title picture did not show' }
    Send-Input $vm $pv['pv_fire'] $pv['in'] 0
    Send-Input $vm $pv['pv_fire'] $pv['in'] 0x10
    Resume-Vice $vm
    if (-not (Wait-Mem $vm $lbl['gstate'] 1 30)) { throw 'the title did not show' }
    foreach ($b in 0, 0x10, 0) { Send-Input $vm $lbl['game_logic'] $lbl['joy'] $b }
    for ($l = 1; $l -le $last; $l++) {
        $v = $p.levels[$l - 1]
        $in = $false                                              # g_level, g_loaded (game.inc), and playing
        for ($t = 0; $t -lt 100 -and -not $in; $t++) {
            $g = Get-Mem $vm 0x7e02 2
            $in = $g[0] -eq $l -and $g[1] -eq $l -and (Get-Mem $vm $lbl['gstate'] 1)[0] -eq 0
            if (-not $in) { Start-Sleep -Milliseconds 200 }
        }
        if ($in) { Hold $vm 0 20 }
        $x = Get-Mem $vm $lbl['px'] 2 -Hold; $x = [math]::Floor(($x[0] + 256 * $x[1] + 6) / 16)
        Check "level $l, $($v.name): loaded and started (column $x)" ($in -and $x -eq $v.start.x)
        $m = (Get-Mem $vm 0x5900 $tune -Hold) -join ' '
        if ($l -eq 1) { $m1 = $m }
        Check "level $($l): the tune is still in place" ($m -eq $m1)
        if (-not $in) { break }
        # A game over, and a continue: the level starts again from memory, just as it was
        if ($l -gt 1) {
            $q = Get-Mem $vm $lbl['mapdata'] 2 -Hold; $at = $q[0] + 256 * $q[1]
            $was = (Get-Mem $vm $at 1800 -Hold) -join ' '         # (packed, every map is longer; the characters after it are animated)
            Put $vm 0x7e09 0; Put $vm $lbl['lives'] 1; Put $vm $lbl['py'] ([byte[]](0, 0x0f))
            for ($t = 0; $t -lt 600 -and (Get-B $vm 'gstate') -ne 5; $t++) { Hold $vm 0 1 }
            $asked = (Get-B $vm 'gstate') -eq 5
            Hold $vm 0 2; Hold $vm 16 2; Hold $vm 0 20
            $x = Get-Mem $vm $lbl['px'] 2 -Hold; $x = [math]::Floor(($x[0] + 256 * $x[1] + 6) / 16)
            $g = Get-Mem $vm 0x7e02 2 -Hold
            Check "level $($l): game over, and a continue starts it again (column $x)" ($asked -and (Get-B $vm 'gstate') -eq 0 -and $g[0] -eq $l -and $g[1] -eq $l -and
                $x -eq $v.start.x -and (Get-B $vm 'lives') -eq 3)
            Check "level $($l): its map and the tune as before" (((Get-Mem $vm $at 1800 -Hold) -join ' ') -eq $was -and ((Get-Mem $vm 0x5900 $tune -Hold) -join ' ') -eq $m1)
        }
        if ($l -eq 1 -and $From -gt 2) { $l = $From - 1; Put $vm 0x7e02 $l }      # (g_level: the next to load is From)
        elseif ($l -ge $To) { break }
        $v = $p.levels[$(if ((Get-Mem $vm 0x7e03 1 -Hold)[0] -eq 1) { 0 } else { $l - 1 })]; $set = $p.tileSets[$v.tileSet]   # (what is loaded)
        for ($y = 0; $y -lt $v.map.height; $y++) { for ($c = 0; $c -lt $v.map.width; $c++) {
            $a = $set.charAttr[$set.tiles[$v.map.rows[$y][$c]].chars[0]]
            if (($a -band 8) -and ($a -band 0x40)) { $gx = $c * 16 + 2; $gy = ($y + 1) * 16 - 20 }
        } }
        Put $vm $lbl['ob_st'] ([byte[]](,2 * (Get-B $vm 'ob_n'))); Put $vm $lbl['e_state'] ([byte[]](,0 * 16))
        Put $vm $lbl['key_on'] 1
        $end = if ($l -eq $last) { 4 } else { 2 }
        # (held at the top of the map until the camera has come along: before, neither the ground nor what lies on it is there)
        for ($t = 0; $t -lt 2500 -and (Get-B $vm 'gstate') -eq 0; $t++) {
            $cam = Get-Mem $vm $lbl['camx'] 2 -Hold
            $y = if ($cam[0] + 256 * $cam[1] + 300 -gt $gx) { $gy } else { 0 }
            Put $vm $lbl['px'] ([byte[]](($gx -band 255), ($gx -shr 8))); Put $vm $lbl['py'] ([byte[]](($y -band 255), ($y -shr 8)))
            Put $vm $lbl['pvy'] ([byte[]](0, 0))
            Hold $vm 0 1
        }
        Check "level $($l): its way out: $(if ($end -eq 4) { 'THE END' } else { 'LEVEL COMPLETE' })" ((Get-B $vm 'gstate') -eq $end)
        Resume-Vice $vm
    }
    if ($l -gt $last) {
    Check 'then the title' (Wait-Mem $vm $lbl['gstate'] 1 30)
    Check 'with level 1 loaded again' ((Get-Mem $vm 0x7e03 1)[0] -eq 1)
    }
} finally { Stop-ViceMon $vm }
if ($fail) { "FAILED: $fail"; exit 1 }
'ALL PASSED'
