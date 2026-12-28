# hazards.ps1 - what hurts in Sundown Gulch (cacti, campfires, spikes), frame by frame in VICE. At each one the sheriff
# first runs into it (a heart lost, once, and he comes out on the other side), then jumps over it (none lost).
# Run build.ps1 and games\sundown-gulch\make.ps1 first. A picture of each level's first goes to build\sundown-gulch\hazard-<level>.png.
#   .\tests\hazards.ps1 [-Levels 1,2,15] [-Std PAL]      (two can run at once, each with its own -Port)
param([int]$Port = 6538, [string]$Levels = '1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16', [string]$Std = 'PAL')
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$out = Join-Path $root 'build\sundown-gulch'
. (Join-Path $PSScriptRoot 'vicemon.ps1')
$lbl = @{}
foreach ($l in Get-Content (Join-Path $root 'build\engine.lbl')) {
    $q = $l.Split(' '); if ($q.Count -ge 3) { $lbl[$q[2].TrimStart('.')] = [Convert]::ToInt32($q[1], 16) }
}
$lvAt = 2 + $lbl['level_file'] - 0x801
$fail = 0
function Check([string]$what, [bool]$ok) { if ($ok) { "  ok    $what" } else { "  FAIL  $what"; $script:fail++ } }
function Put($vm, [int]$addr, [byte[]]$bytes) {
    $end = $addr + $bytes.Length - 1
    $null = Send-Cmd $vm 0x02 ([byte[]](0, ($addr -band 255), ($addr -shr 8), ($end -band 255), ($end -shr 8), 0, 0, 0) + $bytes)
}
function B($vm, [string]$n) { (Get-Mem $vm $lbl[$n] 1 -Hold)[0] }
function W($vm, [string]$n) { $b = Get-Mem $vm $lbl[$n] 2 -Hold; $b[0] + 256 * $b[1] }
$p = (Get-Content -Raw (Join-Path $root 'games\sundown-gulch\sundown-gulch.c64proj') | ConvertFrom-Json).project
foreach ($n in $Levels.Split(',') | ForEach-Object { [int]$_ }) {
    $L = $p.levels[$n - 1]; $set = $p.tileSets[$L.tileSet]
    $hurt = @{}; for ($t = 0; $t -lt $set.tiles.Count; $t++) { foreach ($c in $set.tiles[$t].chars) { if ($set.charAttr[$c] -eq 16) { $hurt[$t] = 1 } } }
    $all = @(); for ($y = 0; $y -lt $L.map.height; $y++) { $r = $L.map.rows[$y]; for ($x = 3; $x -lt $r.Count; $x++) { if ($hurt.ContainsKey([int]$r[$x])) { $all += , @($x, $y) } } }
    $first = $true
    # the row he stands in at column x: above what is solid there
    function Top([int]$x) { $y = $h[1]; while (($set.tiles[$L.map.rows[$y][$x]].chars | ForEach-Object { $set.charAttr[$_] -band 1 }) -contains 1) { $y-- }; $y }
    foreach ($h in $all) {
        # from 3 tiles before it (nearer, if another or a chasm is there), on top of what stands there
        $from = $h[0] - 3
        while ($hurt.ContainsKey([int]$L.map.rows[$h[1]][$from]) -or -not ($set.tiles[$L.map.rows[$h[1] + 1][$from]].chars | Where-Object { $set.charAttr[$_] -band 3 })) { $from++ }
        $top = Top $from; while ($from -lt $h[0] - 1 -and (Top ($from + 1)) -lt $top) { $from++; $top = Top $from }
        $edge = -20; if ($top -lt $h[1]) { $edge = ($from - $h[0]) * 16 + 10; while ((Top ([math]::Floor(($edge + 16) / 16) + $h[0])) -eq $top) { $edge += 16 } }   # (jump before the end of that)
        $b = [IO.File]::ReadAllBytes((Join-Path $out "level-$n.prg"))
        $b[$lvAt + 13] = $from -band 255; $b[$lvAt + 73] = $from -shr 8; $b[$lvAt + 14] = $top
        $b[$lvAt + 44] = $b[$lvAt + 44] -bor 1                # LF_FLAGS: play at once, no title
        $f = Join-Path $out "test-hazard-$Port.prg"; [IO.File]::WriteAllBytes($f, $b)
        $res = @()
        $vm = Start-ViceMon "-$($Std.ToLower()) -autostartprgmode 1 -autostart `"$f`"" $Port
        try {
            foreach ($jump in 0, 1, 2, 3) {                   # (0: run into it; then jumps, each later, until one clears it)
                if ($jump -gt 1) { if ($res[3] -eq '3' -and $res[4]) { break }; $res = $res[0..2]; $edge = @(-26, -18)[$jump - 2] }
                if (-not (Stop-At $vm $lbl['game_logic'] 60)) { throw 'the game did not start' }
                if ($jump) {                                  # back to where he started
                    $x = $from * 16; $y = ($top + 1) * 16 - 20; Put $vm $lbl['py'] ([byte[]](($y -band 255), ($y -shr 8))); Put $vm $lbl['pvy'] ([byte[]](0, 0)); Put $vm $lbl['px'] ([byte[]](($x -band 255), ($x -shr 8))); Put $vm $lbl['pvx'] ([byte[]](0, 0))
                }
                Put $vm $lbl['hearts'] ([byte[]](3)); Put $vm $lbl['invul'] ([byte[]](0)); $lives = B $vm 'lives'
                for ($t = 0; $t -lt 90; $t++) {
                    if (-not (Stop-At $vm $lbl['game_logic'])) { throw 'the game stopped' }
                    Put $vm $lbl['e_state'] ([byte[]](, 0 * 16))
                    $x = (W $vm 'px') + 6 - $h[0] * 16        # his middle, from its left edge
                    if ($x -gt 24) { break }
                    if ($first -and -not $jump -and $x -gt -14) { Save-Shot $vm (Join-Path $out "hazard-$n.png"); $first = $false }
                    $bits = 8; if ($jump -and $x -gt $edge) { $bits = 9 }
                    Put $vm $lbl['joy'] ([byte[]]((-bnot $bits) -band 255))
                }
                $res += "$(B $vm 'hearts')"; $res += [int]($x -gt 24); $res += $lives - (B $vm 'lives')
            }
        } finally { Stop-ViceMon $vm }
        Check "$Std, level $n, column $($h[0]): run into, hearts 3 -> $($res[0]); jumped over, 3 -> $($res[3]); past it: $($res[1]), $($res[4])" (($res -join ' ') -eq '2 1 0 3 1 0')
    }
}
if ($fail) { "FAILED: $fail"; exit 1 }
'ALL PASSED'
