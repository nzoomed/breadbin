# where.ps1 - where a busy frame's time goes: the fights of speed.ps1 (Sundown Gulch's ambushes, the same
# moves), with every part of the main loop and every interrupt timed. VICE notes the start of each part
# with its clock (a trace: the game runs as it would).
# Times are raster lines (PAL: 312 a frame, NTSC: 263), with what the VIC takes from the processor in them;
# an interrupt's time is its own, not the part's it came in. A frame is missed when the parts up to the new sprite
# list ("must") aren't done by the next flip. Run build.ps1 and games\sundown-gulch\make.ps1 first.
#   .\tests\where.ps1 [-Frames 400] [-Levels 1,2,15] [-Std PAL,NTSC]
param([int]$Port = 6526, [int]$Frames = 400, [string]$Levels = '1,2,3,4', [string]$Std = 'PAL,NTSC')
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$out = Join-Path $root 'build\sundown-gulch'
. (Join-Path $PSScriptRoot 'vicemon.ps1')
$lbl = @{}
foreach ($l in Get-Content (Join-Path $root 'build\engine.lbl')) {
    $q = $l.Split(' '); if ($q.Count -ge 3) { $lbl[$q[2].TrimStart('.')] = [Convert]::ToInt32($q[1], 16) }
}
$lvAt = 2 + $lbl['level_file'] - 0x801
function Put($vm, [int]$addr, [byte[]]$bytes) {
    $end = $addr + $bytes.Length - 1
    $null = Send-Cmd $vm 0x02 ([byte[]](0, ($addr -band 255), ($addr -shr 8), ($end -band 255), ($end -shr 8), 0, 0, 0) + $bytes)
}
# the parts of the main loop, in order: label, what it is, and whether it must be done before the flip
$parts = @(
    @('far_frame', 'far scenery', 1), @('colour_apply', 'colours after a scroll step', 1), @('anims_copy', 'animated tiles', 1),
    @('prep_early', 'next screen, before the logic', 1), @('pal_time', 'input and small things', 1),
    @('player_update', 'the player', 1), @('shots_update', 'shots', 1), @('enemies_update', 'enemies', 1), @('goal_tick', 'input and small things', 1),
    @('camera_follow', 'camera', 1), @('move_camera', 'camera', 1),
    @('mux_begin', 'drawing the player and shots', 1), @('draw_enemies', 'drawing the enemies', 1), @('mux_finish', 'sorting the sprites', 1),
    @('hud_update', 'status bar', 1), @('music_main', 'music and sounds', 0), @('stream_frame', 'map ahead', 0), @('colour_pre', 'colours of the next step', 0),
    @('prep_timed', 'next screen, time left', 0), @('main_loop', 'waiting', 0))
$irqs = @(@('flip_irq', 'interrupt: flip'), @('mux_irq', 'interrupt: sprites'), @('hud_irq', 'interrupt: status bar'), @('sky_nmi', 'interrupt: sky'))
$names = @(($parts + $irqs) | ForEach-Object { $_[1] } | Select-Object -Unique)

function Measure-Fight([string]$m, [int[]]$a) {
    $b = [IO.File]::ReadAllBytes((Join-Path $out "level-$($a[0]).prg"))
    $b[$lvAt + 13] = $a[1] -band 255; $b[$lvAt + 73] = $a[1] -shr 8; $b[$lvAt + 14] = $a[2]
    $b[$lvAt + 44] = $b[$lvAt + 44] -bor 1                            # LF_FLAGS: play at once, no title
    $f = Join-Path $out "test-where-$Port.prg"; [IO.File]::WriteAllBytes($f, $b)
    $log = Join-Path $root "build\where-$Port.log"; if (Test-Path $log) { Remove-Item $log }
    $vm = Start-ViceMon "-$($m.ToLower()) -monlog -monlogname `"$log`" -autostartprgmode 1 -autostart `"$f`"" $Port
    $at = @{}; $isIrq = @{}; $infos = New-Object Collections.ArrayList
    try {
        if (-not (Stop-At $vm $lbl['game_logic'] 60)) { throw 'the game did not start' }
        # address -> what starts there, or 0: an interrupt's end
        foreach ($p in $parts) { $at[$lbl[$p[0]]] = $p[1] }
        foreach ($p in $irqs) { $at[$lbl[$p[0]]] = $p[1]; $isIrq[$lbl[$p[0]]] = 1 }
        $c = Get-Mem $vm $lbl['irq_exit'] 12 -Hold; $e = [array]::IndexOf($c, [byte]0x40); $at[$lbl['irq_exit'] + $e] = 0
        $c = Get-Mem $vm $lbl['sky_nmi'] 80 -Hold; $e = 0; while ($c[$e] -ne 0x68 -or $c[$e + 1] -ne 0x40) { $e++ }; $at[$lbl['sky_nmi'] + $e + 1] = 0
        foreach ($x in $at.Keys) { $null = Send-Cmd $vm 0x12 ([byte[]](($x -band 255), ($x -shr 8), ($x -band 255), ($x -shr 8), 0, 1, 4, 0, 0)) }
        # the fight, as speed.ps1's (some frames more: the end of the trace is lost with VICE)
        for ($k = 0; $k -lt $Frames + 60; $k++) {
            if (-not (Stop-At $vm $lbl['game_logic'])) { throw 'the game stopped' }
            $bits = $(if ([math]::Floor($k / 60) % 2) { 4 } else { 8 }) -bor $(if ($k % 48 -lt 20) { 1 } else { 0 }) -bor $(if ($k % 8 -lt 4) { 16 } else { 0 })
            Put $vm $lbl['joy'] ([byte[]]((-bnot $bits) -band 255))
            Put $vm $lbl['invul'] ([byte[]](255)); Put $vm $lbl['ammo'] ([byte[]](0x50))
            # (colour: this frame's; the rest is as the frame before left it)
            $act = 0; foreach ($q in (Get-Mem $vm $lbl['e_act'] 16 -Hold)) { if ($q) { $act++ } }
            # the scroll step whose colours this frame writes: the characters the view moved by
            $cx = [BitConverter]::ToUInt16((Get-Mem $vm $lbl['camx'] 2 -Hold), 0) -shr 3; $cy = [BitConverter]::ToUInt16((Get-Mem $vm $lbl['camy'] 2 -Hold), 0) -shr 3
            $step = if ($k -and $cy -lt $wasy) { 'up' } elseif ($k -and $cy -gt $wasy) { 'down' } elseif ($k -and $cx -ne $wasx) { 'side' } else { '-' }
            if ($k -and $step -in 'up', 'down' -and $cx -ne $wasx) { $step += ' and side' }
            $wasx = $cx; $wasy = $cy
            $null = $infos.Add(@{ step = $step; colour = (Get-Mem $vm $lbl['had_colour'] 1 -Hold)[0]; sprites = (Get-Mem $vm $lbl['v_count'] 1 -Hold)[0]; enemies = $act })
        }
    } finally { Stop-ViceMon $vm }
    $logic = $lbl['game_logic']; $flip = $lbl['flip_irq']; $far = $lbl['far_frame']
    $rows = New-Object Collections.ArrayList; $stack = New-Object Collections.Stack
    $cur = 'waiting'; $sum = @{}; $flips = 0; $last = [long]-1; $n = -2; $ready = 0; $t0 = [long]0
    $rx = [regex]'^\.C:([0-9a-f]{4}) .*?(\d+)\s*$'
    foreach ($line in [IO.File]::ReadLines($log)) {
        if (-not $line.StartsWith('.C:')) { continue }
        $q = $rx.Match($line); if (-not $q.Success) { continue }
        $pc0 = [Convert]::ToInt32($q.Groups[1].Value, 16); $t = [long]$q.Groups[2].Value
        if ($pc0 -eq $logic) { if ($t -ne $last) { $n++ }; $isLogic = $true } else { $isLogic = $false }
        $what = $at[$pc0]
        if (-not $isLogic -and $null -eq $what) { continue }
        if ($last -ge 0) { $sum[$cur] += $t - $last }
        if ($t -eq $last -and -not $isLogic -and $pc0 -eq $was) { continue }                   # (told twice)
        $last = $t; $was = $pc0
        if ($isLogic) { continue }
        if ($isIrq[$pc0]) { $stack.Push($cur); $cur = $what; if ($pc0 -eq $flip) { $flips++ } }
        elseif ($what -is [int]) { if ($stack.Count) { $cur = $stack.Pop() } }
        else {
            if ($pc0 -eq $far) {                                      # a new frame: the last one's times
                if ($flips -and $n -ge 1 -and $n + 1 -lt $infos.Count -and $rows.Count -lt $Frames) {
                    $null = $rows.Add(@{ sum = $sum; flips = $flips; info = @{ step = $infos[$n].step; colour = $infos[$n].colour; sprites = $infos[$n + 1].sprites; enemies = $infos[$n + 1].enemies; ready = $ready } })
                }
                $sum = @{}; $flips = 0; $t0 = $t
            }
            elseif ($pc0 -eq $lbl["music_main"]) { $ready = $t - $t0 }     # all that must be done is
            $cur = $what
        }
    }
    return , @($rows | Select-Object -Skip 1)
}

# where each ambush is (as speed.ps1): levels 1 to 4 by hand, the rest where the first of the gang on the ground stands
$place = @{ 1 = @(152, 11); 2 = @(187, 10); 3 = @(138, 10); 4 = @(157, 10) }
$p = (Get-Content -Raw (Join-Path $root 'games\sundown-gulch\sundown-gulch.c64proj') | ConvertFrom-Json).project
for ($i = 5; $i -le $p.levels.Count; $i++) {
    $o = $p.levels[$i - 1].objects | Where-Object { $_.again } | Sort-Object { -$_.y }, x | Select-Object -First 1
    $place[$i] = @($o.x, $o.y)
}
foreach ($m in $Std.Split(',')) {
    $cpl = if ($m -eq 'NTSC') { 65 } else { 63 }
    foreach ($l in $Levels.Split(',')) {
        $a = @([int]$l) + $place[[int]$l]
        $rows = Measure-Fight $m $a
        $flips = ($rows | ForEach-Object { $_.flips } | Measure-Object -Sum).Sum
        $late = @($rows | Where-Object { $_.flips -gt 1 })
        "$m, level $($a[0]): $($rows.Count) frames of the game in $flips of the screen: missed $($flips - $rows.Count) ($([math]::Round(100 * (1 - $rows.Count / $flips), 1))%)"
        '{0,-32}{1,9}{2,9}{3,9}' -f 'raster lines', 'average', 'longest', 'in late'
        foreach ($n in $names) {
            $v = $rows | ForEach-Object { [double]$_.sum[$n] / $cpl } | Measure-Object -Average -Maximum
            $w = if ($late) { ($late | ForEach-Object { [double]$_.sum[$n] / $cpl } | Measure-Object -Average).Average } else { 0 }
            '  {0,-30}{1,9:n1}{2,9:n1}{3,9:n1}' -f $n, $v.Average, $v.Maximum, $w
        }
        $y = $rows | ForEach-Object { $_.info.ready / $cpl } | Sort-Object
        "  what must be done takes $([math]::Round(($y | Measure-Object -Average).Average)) lines on average, 1 frame in 10 more than $([math]::Round($y[[int]($y.Count * 0.9)])), the longest $([math]::Round($y[-1])) (a frame: $(if ($m -eq "NTSC") { 263 } else { 312 }))"
        $g = { param($set, $k) if ($set) { [math]::Round(($set | ForEach-Object { [double]$_.info[$k] } | Measure-Object -Average).Average, 1) } }
        "  enemies moving: $(& $g $rows 'enemies') (late: $(& $g $late 'enemies')); sprites: $(& $g $rows 'sprites') (late: $(& $g $late 'sprites')); after a scroll step: $(@($rows | Where-Object { $_.info.colour }).Count) of $($rows.Count) (late: $(@($late | Where-Object { $_.info.colour }).Count) of $($late.Count))"
        "  frames right after a step (late): $(('side', 'up', 'down', 'up and side', 'down and side' | ForEach-Object { $s = $_; "$s $(@($rows | Where-Object { $_.info.step -eq $s }).Count) ($(@($late | Where-Object { $_.info.step -eq $s }).Count))" }) -join ', '); others late: $(@($late | Where-Object { $_.info.step -eq '-' }).Count)"
        $csv = Join-Path $root "build\where-$m-$($a[0]).csv"
        $i = 0
        @("frame;flips;ready;enemies;sprites;colour;step;$($names -join ';')") + @($rows | ForEach-Object { $r = $_; $i++
            "$i;$($r.flips);$([math]::Round($r.info.ready / $cpl, 1));$($r.info.enemies);$($r.info.sprites);$($r.info.colour);$($r.info.step);" + (($names | ForEach-Object { [math]::Round([double]$r.sum[$_] / $cpl, 1) }) -join ';') }) | Set-Content $csv
        ''
    }
}
