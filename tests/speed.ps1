# speed.ps1 - how fast the game and its music run in a crowd: Sundown Gulch's
# ambushes, with the sheriff running, jumping and shooting among the gang (kept
# alive, with shots to spare). VICE counts, over some hundred frames of the game, the screen's frames (flip_irq), the game's (game_logic: it
# misses some when there is too much to do) and the music's and sound effects'
# (sfx_update), which must keep the screen's whatever the game does (on NTSC
# five frames in six); also how often the camera waits for the next screen. Run build.ps1 and games\sundown-gulch\make.ps1 first.
#   .\tests\speed.ps1 [-Frames 400] [-Levels 1,2,3] [-Std PAL,NTSC]
# (several can run at once, each with its own -Port)
param([int]$Port = 6524, [int]$Frames = 400, [string]$Levels = '1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16', [string]$Std = 'PAL,NTSC')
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
# a checkpoint that counts and doesn't stop; its hits so far
function Add-Counter($vm, [int]$addr) {
    $d = Send-Cmd $vm 0x12 ([byte[]](($addr -band 255), ($addr -shr 8), ($addr -band 255), ($addr -shr 8), 0, 1, 4, 0, 0))
    return ,[byte[]]$d[0..3]
}
function Get-Count($vm, [byte[]]$id) { [BitConverter]::ToInt32((Send-Cmd $vm 0x11 $id), 13) }

# where each ambush is: levels 1 to 4 by hand, the rest where the first of the gang on the ground stands
$at = @{ 1 = @(152, 11); 2 = @(187, 10); 3 = @(138, 10); 4 = @(157, 10) }
$p = (Get-Content -Raw (Join-Path $root 'games\sundown-gulch\sundown-gulch.c64proj') | ConvertFrom-Json).project
for ($i = 5; $i -le $p.levels.Count; $i++) {
    $o = $p.levels[$i - 1].objects | Where-Object { $_.again } | Sort-Object { -$_.y }, x | Select-Object -First 1
    $at[$i] = @($o.x, $o.y)
}
foreach ($m in $Std.Split(',')) {
    foreach ($n in $Levels.Split(',')) {
        $a = @([int]$n) + $at[[int]$n]
        $b = [IO.File]::ReadAllBytes((Join-Path $out "level-$($a[0]).prg"))
        $b[$lvAt + 13] = $a[1] -band 255; $b[$lvAt + 73] = $a[1] -shr 8; $b[$lvAt + 14] = $a[2]
        $b[$lvAt + 44] = $b[$lvAt + 44] -bor 1                # LF_FLAGS: play at once, no title
        $f = Join-Path $out "test-speed-$Port.prg"; [IO.File]::WriteAllBytes($f, $b)
        $vm = Start-ViceMon "-$($m.ToLower()) -autostartprgmode 1 -autostart `"$f`"" $Port
        try {
            if (-not (Stop-At $vm $lbl['game_logic'] 60)) { throw 'the game did not start' }
            $c = foreach ($n in 'flip_irq', 'game_logic', 'sfx_update', 'count_wait') { ,(Add-Counter $vm $lbl[$n]) }
            $most = 0
            for ($t = 0; $t -lt $Frames; $t++) {
                if (-not (Stop-At $vm $lbl['game_logic'])) { throw 'the game stopped' }
                # 60 frames right, 60 left; a jump every 48; fire every other 4 frames
                $bits = $(if ([math]::Floor($t / 60) % 2) { 4 } else { 8 }) -bor $(if ($t % 48 -lt 20) { 1 } else { 0 }) -bor $(if ($t % 8 -lt 4) { 16 } else { 0 })
                Put $vm $lbl['joy'] ([byte[]]((-bnot $bits) -band 255))
                Put $vm $lbl['invul'] ([byte[]](255)); Put $vm $lbl['ammo'] ([byte[]](0x50))
                if ($t % 10 -eq 0) { $k = 0; foreach ($e in (Get-Mem $vm $lbl['e_state'] 16 -Hold)) { if ($e) { $k++ } }; if ($k -gt $most) { $most = $k } }
            }
            $h = $c | ForEach-Object { Get-Count $vm $_ }
            $slow = [math]::Round(100 * (1 - $h[1] / $h[0]), 1)
            $want = if ($m -eq 'NTSC') { $h[0] * 5 / 6 } else { $h[0] }
            Check "$m, level $($a[0])'s ambush, up to $most enemies: the music plays $($h[2]) of $([int]$want) frames (the game misses $slow%, the camera waits $($h[3]) times)" (
                $h[0] -gt 100 -and [math]::Abs($h[2] - $want) -le 3)
        } finally { Stop-ViceMon $vm }
    }
}
if ($fail) { "FAILED: $fail"; exit 1 }
'ALL PASSED'
