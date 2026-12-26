# camera.ps1 - does the view move evenly on diagonal jumps and falls? The sheriff jumps up onto the first buildings of Sundown
# Gulch's Main Street and drops off them, both ways, without enemies; frame by frame (VICE stops at each game_logic), while he runs at full
# speed he must stay at his place on the screen (NTSC has less time to prepare one: a few pixels when he sets off while it climbs): a view that can't have a new screen for each axis in time stands
# still sideways and then catches up (roadmap, B7), which pushes him off it. Run build.ps1 and games\sundown-gulch\make.ps1 first.
#   .\tests\camera.ps1 [-Std PAL,NTSC]      (several can run at once, each with its own -Port)
param([int]$Port = 6535, [string]$Std = 'PAL,NTSC')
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
# name, the tile he starts at, then joystick bits (1 up, 4 left, 8 right) x frames
$runs = @(
    @('up to the roof, to the right', 12, 11, '8*6,9*20,8*25,9*20,8*70'),
    @('the same, sooner', 13, 11, '8*3,9*20,8*20,9*20,8*70'),
    @('off the roof, to the right', 18, 5, '8*100'),
    @('up from the awning, there and back', 17, 8, '9*20,8*40,5*20,4*50'),
    @('up to the roof, to the left', 24, 11, '4*6,5*20,4*20,5*20,4*70'),
    @('the same, sooner (left)', 23, 11, '4*3,5*20,4*16,5*20,4*70'),
    @('off the roof, to the left', 18, 5, '4*100'))
$zp = 'px', 'pvx', 'camx', 'camy', 'py'
$lo = ($zp | ForEach-Object { $lbl[$_] } | Measure-Object -Minimum).Minimum
$len = ($zp | ForEach-Object { $lbl[$_] } | Measure-Object -Maximum).Maximum + 2 - $lo
foreach ($m in $Std.Split(',')) {
    $full = if ($m -eq 'NTSC') { 320 } else { 384 }               # (nearly his top speed, 1/256 pixels a frame: 5/6 of it on NTSC)
    $all = 0
    foreach ($r in $runs) {
        $b = [IO.File]::ReadAllBytes((Join-Path $out 'level-1.prg'))
        $b[$lvAt + 13] = $r[1]; $b[$lvAt + 73] = 0; $b[$lvAt + 14] = $r[2]
        $b[$lvAt + 44] = $b[$lvAt + 44] -bor 1                    # LF_FLAGS: play at once, no title
        $b[$lvAt + $b[$lvAt + 28] + 256 * $b[$lvAt + 29]] = 0xff  # no enemies
        $f = Join-Path $out "test-camera-$Port.prg"; [IO.File]::WriteAllBytes($f, $b)
        $vm = Start-ViceMon "-$($m.ToLower()) -autostartprgmode 1 -autostart `"$f`"" $Port
        try {
            if (-not (Stop-At $vm $lbl['game_logic'] 60)) { throw 'the game did not start' }
            $off = 0; $still = 0; $n = 0; $was = $null; $there = 0; $down = 0
            foreach ($s in ('0*20,' + $r[3]).Split(',')) {
                $w = $s.Split('*')
                for ($i = 0; $i -lt [int]$w[1]; $i++) {
                    Put $vm $lbl['joy'] ([byte[]]((-bnot [int]$w[0]) -band 255))
                    if (-not (Stop-At $vm $lbl['game_logic'])) { throw 'the game stopped' }
                    $d = Get-Mem $vm $lo $len -Hold
                    $v = @{}; foreach ($k in $zp) { $v[$k] = [int][BitConverter]::ToInt16($d, $lbl[$k] - $lo) }
                    $at = $v.px - $v.camx; $dir = [math]::Sign($v.pvx)
                    # at full speed, once he has got to the edge of the middle (DZ_LEFT, DZ_RIGHT)
                    if ([math]::Abs($v.pvx) -lt $full -or $dir -ne $there) { $there = 0 }
                    if ([math]::Abs($v.pvx) -ge $full -and (($dir -gt 0 -and $at -ge 162) -or ($dir -lt 0 -and $at -le 130))) { $there = $dir }
                    if ($there) {
                        $n++; $off += [math]::Abs($at - $(if ($dir -gt 0) { 162 } else { 130 }))
                        if ($was -and $was.camx -eq $v.camx) { $still++ }
                    }
                    $down = [math]::Max($down, $v.py - $v.camy); $was = $v
                }
            }
        } finally { Stop-ViceMon $vm }
        $all += $off
        Check "$m, $($r[0]): in $n frames at full speed he is pushed $off pixels off his place in all, the view stands still in $still" ($n -gt 30 -and $off -le 6 -and $still -le 3)
        if ($down -gt 164) { Check "$m, $($r[0]): he stays on the screen (his top at $down)" $false }
    }
    "        ($m`: $all pixels in all)"
}
if ($fail) { "FAILED: $fail"; exit 1 }
'ALL PASSED'
