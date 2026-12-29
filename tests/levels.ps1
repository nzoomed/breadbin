# levels.ps1 - plays the ends of Sundown Gulch's levels 5 to 16 (games\sundown-gulch) in VICE, from what the project says is
# in them: every door goes in and out again; the ambush keeps coming, 4 at a time, and a life lost brings all of it back; the
# way out is locked until the gang near it is beaten (and asks for the key where there is one), then ends the level. A screenshot of each
# start, ambush and goal: build\sundown-gulch\shot-*.png. Run build.ps1 and games\sundown-gulch\make.ps1 first.
#   .\tests\levels.ps1 [-Levels 5,6]      (several can run at once, each with its own -Port)
param([int]$Port = 6527, [string]$Levels = '5,6,7,8,9,10,11,12,13,14,15,16')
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
# A level's game file with the player starting at tile (x, y), as the editor's
# "play from here" makes it: the start is in the level's header
# (src\level_format.inc), so the camera starts there too
$lvAt = 2 + $lbl['level_file'] - 0x801                            # the level block in the file
function New-GameAt([int]$level, [int]$x, [int]$y, [string]$name, [switch]$NoEnemies) {
    $b = [IO.File]::ReadAllBytes((Join-Path $out "level-$level.prg"))
    $b[$lvAt + 13] = $x -band 255; $b[$lvAt + 73] = $x -shr 8; $b[$lvAt + 14] = $y
    if ($NoEnemies) { $b[$lvAt + $b[$lvAt + 28] + 256 * $b[$lvAt + 29]] = 0xff }     # (the object list ends at once)
    $f = Join-Path $out "test-$name.prg"
    [IO.File]::WriteAllBytes($f, $b)
    return $f
}
# (-NoEnemies: with none, so none gets in the way)
# Boots a game: fire on the title picture, then on the title
function Start-Game([string]$file) {
    $vm = Start-ViceMon "-autostartprgmode 1 -autostart `"$file`"" $Port
    $head = [IO.File]::ReadAllBytes($file)
    if ($head[$lvAt + 74] -or $head[$lvAt + 75]) {                  # (a big level's own game has no title picture)
        if (-not (Stop-At $vm $pv['pv_fire'] 60)) { Stop-ViceMon $vm; throw 'the title picture did not show' }
        Send-Input $vm $pv['pv_fire'] $pv['in'] 0
        Send-Input $vm $pv['pv_fire'] $pv['in'] 0x10
        Resume-Vice $vm
    }
    if (-not (Wait-Mem $vm $lbl['gstate'] 1 30)) { Stop-ViceMon $vm; throw 'the title did not show' }
    Send-Input $vm $lbl['game_logic'] $lbl['joy'] 0
    Send-Input $vm $lbl['game_logic'] $lbl['joy'] 0x10
    Send-Input $vm $lbl['game_logic'] $lbl['joy'] 0
    return $vm
}

function Get-Word($vm, [string]$n) { $b = Get-Mem $vm $lbl[$n] 2 -Hold; return $b[0] + 256 * $b[1] }
function Get-B($vm, [string]$n, [int]$i = 0) { return (Get-Mem $vm ($lbl[$n] + $i) 1 -Hold)[0] }

$p = (Get-Content -Raw (Join-Path $root 'games\sundown-gulch\sundown-gulch.c64proj') | ConvertFrom-Json).project
$last = $p.levels.Count
foreach ($l in $Levels.Split(',') | ForEach-Object { [int]$_ }) {
    $v = $p.levels[$l - 1]; $set = $p.tileSets[$v.tileSet]; $name = "level $l, $($v.name)"
    # the way out: the lowest tile that is a locked goal ($28 a checkpoint, $48 locked, $80 with the key)
    $goal = $null; $key = $false
    for ($y = 0; $y -lt $v.map.height; $y++) { for ($x = 0; $x -lt $v.map.width; $x++) {
        $a = $set.charAttr[$set.tiles[$v.map.rows[$y][$x]].chars[0]]
        if (($a -band 8) -and ($a -band 0x40)) { $goal = @($x, $y); $key = [bool]($a -band 0x80) }
    } }
    $gang = @($v.objects | Where-Object { $_.again } | Sort-Object { -$_.y }, x)
    $all = 0; $back = 0; foreach ($o in $gang) { $all += 1 + $o.again; $back += $o.again }

    # the start, and the doors
    $vm = Start-Game (New-GameAt $l $v.start.x $v.start.y "l$l-$Port")
    try {
        Hold $vm 0 30
        Check "${name}: starts" ((Get-B $vm 'gstate') -eq 0 -and (Get-B $vm 'on_ground') -eq 1)
        Save-Shot $vm "$out\shot-$l-start.png"
    } finally { Stop-ViceMon $vm }
    foreach ($d in $v.doors) {
        $vm = Start-Game (New-GameAt $l $d.x $d.y "l$l-$Port" -NoEnemies)
        try {
            Hold $vm 0 5; Hold $vm 1 12
            $x = Get-Word $vm 'px'; $in = [math]::Floor(($x + 6) / 16)
            Hold $vm 0 20
            Save-Shot $vm "$out\shot-$l-inside-$($d.tx).png"
            Hold $vm 1 12
            $x2 = [math]::Floor(((Get-Word $vm 'px') + 6) / 16)
            Check "${name}: the door at column $($d.x) goes to $in, and back to $x2" ($in -eq $d.tx -and $x2 -eq $d.x)
        } finally { Stop-ViceMon $vm }
    }

    # a jump from upstairs in a room: never up onto its ceiling, where there is no way down (a platform is caught up to 7 pixels short)
    $n = 0
    foreach ($r in $v.rooms) {
        $n++; $to = if ($n -lt $v.rooms.Count) { $v.rooms[$n] } else { $v.map.width }
        $one = { param($x, $y) $set.charAttr[$set.tiles[$v.map.rows[$y][$x]].chars[0]] -band 2 }
        # (a ceiling of boards from wall to wall, 4 above a floor)
        $top = 0..($v.map.height - 6) | Where-Object { $y = $_; (& $one ($r + 2) $y) -and (& $one ($r + 2) ($y + 4)) -and -not (($r + 1)..($to - 2) | Where-Object { -not (& $one $_ $y) }) } | Select-Object -First 1
        if ($null -eq $top) { continue }
        $vm = Start-Game (New-GameAt $l ($r + 2) ($top + 3) "l$l-$Port" -NoEnemies)
        try {
            Hold $vm 0 10; $from = (Get-Word $vm 'py') + 20
            Hold $vm 1 45; Hold $vm 0 3; Hold $vm 1 45; Hold $vm 0 45
            $feet = (Get-Word $vm 'py') + 20
            Save-Shot $vm "$out\shot-$l-upstairs-$r.png"
            Check "${name}: a jump upstairs in the room at column $r comes down again (feet at $from, then $feet)" ($from -eq ($top + 4) * 16 -and $feet -eq $from)
        } finally { Stop-ViceMon $vm }
    }

    # the ambush, as in sundown.ps1: whoever comes back and is on the screen is beaten, one at a time
    $vm = Start-Game (New-GameAt $l $gang[0].x $gang[0].y "l$l-$Port")
    try {
        Hold $vm 0 10
        $n = Get-B $vm 'ob_n'
        $ol = Get-Mem $vm $lbl['ob_xl'] $n -Hold; $oh = Get-Mem $vm $lbl['ob_xh'] $n -Hold; $ot = Get-Mem $vm $lbl['ob_t'] $n -Hold
        $beh = Get-Mem $vm $lbl['et_beh'] 4 -Hold                # (a ride's bits say how far it goes: rides.inc)
        $list = @(0..($n - 1) | Where-Object { ($ot[$_] -band 0xe0) -and $beh[$ot[$_] -band 3] -ne 4 })
        $was = @{}; $down = @{}; $beaten = 0; $came = @(); $wait = 0; $slow = 0; $idle = 0; $most = 0; $was10 = -1; $jump = 0
        for ($t = 0; $t -lt 3000; $t++) {
            $idle++
            # (nobody to be seen: he walks towards the nearest one left, to where that one is now if he has come back and waits off the screen, and jumps where he is stuck)
            $bits = 0
            if ($idle -gt 60) {
                $px = Get-Word $vm 'px'
                if ($idle % 10 -eq 0) { if ($px -eq $was10) { $jump = 30 }; $was10 = $px }
                $to = $list | Where-Object { (Get-B $vm 'ob_st' $_) -lt 2 } | ForEach-Object { if ($was.ContainsKey($_)) { $i = $was[$_]; (Get-B $vm 'e_xl' $i) + 256 * (Get-B $vm 'e_xh' $i) } else { $ol[$_] + 256 * $oh[$_] } } | Sort-Object { [math]::Abs($_ - $px) } | Select-Object -First 1
                if ($null -ne $to) { $bits = if ($to -lt $px) { 4 } else { 8 } }
                if ($jump -gt 0) { $jump--; $bits = $bits -bor 1 }
            } else { $was10 = -1; $jump = 0 }
            Hold $vm $bits 1
            Put $vm $lbl['invul'] 200
            if ($t -eq 60) { Save-Shot $vm "$out\shot-$l-ambush.png" }
            $st = Get-Mem $vm $lbl['e_state'] 16 -Hold; $eo = Get-Mem $vm $lbl['e_obj'] 16 -Hold
            $vis = @{}; $vn = Get-B $vm 'vis_n'; $ve = Get-Mem $vm $lbl['vis_e'] 16 -Hold
            for ($i = 0; $i -lt $vn; $i++) { $vis[[int]$ve[$i]] = 1 }
            $now = @{}; foreach ($i in 0..15) { if ($st[$i] -eq 1 -and $list -contains [int]$eo[$i]) { $now[[int]$eo[$i]] = $i } }
            if ($now.Count -gt $most) { $most = $now.Count }
            foreach ($o in $now.Keys) { if ($down.ContainsKey($o) -and -not $was.ContainsKey($o)) {
                $i = $now[$o]; $came += (Get-B $vm 'e_xl' $i) + 256 * (Get-B $vm 'e_xh' $i) - (Get-Word $vm 'camx')
                if ($t - $down[$o] -gt $slow) { $slow = $t - $down[$o] }
                $down.Remove($o)
            } }
            # (he has walked on, and its place is out of range: it waits there, src/enemies.inc, and its time starts when he is back)
            if ($down.Count -and $idle -gt 20) { $lo = Get-Word $vm 'act_lo'; $hi = Get-Word $vm 'act_hi'; foreach ($o in @($down.Keys)) { $h = $ol[$o] + 256 * $oh[$o]; if ($h -lt $lo -or $h -ge $hi) { $down[$o] = $t } } }
            $was = $now
            if ($wait) { $wait--; continue }
            foreach ($o in $now.Keys) { $i = $now[$o]; if ($vis[$i]) {
                if ((Get-B $vm 'ob_t' $o) -band 0x1c) { $down[$o] = $t }
                Put $vm ($lbl['e_timer'] + $i) 1; Put $vm ($lbl['e_state'] + $i) 2
                $beaten++; $wait = 20; $idle = 0; break
            } }
            if (@($list | Where-Object { (Get-B $vm 'ob_st' $_) -lt 2 }).Count -eq 0) { break }
        }
        Check "${name}: $beaten of the $all who keep coming beaten in $t frames, at most $most at a time" ($beaten -eq $all -and $most -le 4)
        Check "${name}: the $($came.Count) that come back start off the screen ($(($came | Sort-Object -Unique) -join ' ')), at most $slow frames after they were beaten" (
            $came.Count -eq $back -and -not ($came | Where-Object { $_ -gt -16 -and $_ -lt 320 }) -and $slow -le 40)
        Set-Mem $vm $lbl['py'] ([byte[]](0, 0x0f))                # falls out: a life
        Hold $vm 0 150
        $left = 0; foreach ($i in $list) { if ((Get-B $vm 'ob_st' $i) -lt 2) { $left += 1 + (((Get-B $vm 'ob_t' $i) -shr 2) -band 7) } }
        Check "${name}: a life lost brings them all back ($left)" ($left -eq $all)
    } finally { Stop-ViceMon $vm }

    # the way out
    $vm = Start-Game (New-GameAt $l $goal[0] $goal[1] "l$l-$Port")
    try {
        $end = if ($l -eq $last) { 4 } else { 2 }
        # (alive, and the gang waiting: nobody is near enough to push him about)
        for ($i = 0; $i -lt 90; $i++) { Hold $vm 0 1; Put $vm $lbl['invul'] 200 }
        Check "${name}: the way out stays locked while the gang is there" ((Get-B $vm 'gstate') -eq 0 -and (Get-B $vm 'gl_msg') -gt 0)
        Save-Shot $vm "$out\shot-$l-locked.png"
        if ($key) {
            Check "${name}: and asks for the key" ((Get-B $vm 'gl_n') -eq 0)
            Put $vm $lbl['key_on'] 1
            for ($i = 0; $i -lt 70; $i++) { Hold $vm 0 1; Put $vm $lbl['invul'] 200 }
        }
        $want = 0; foreach ($o in $v.objects) { if ([math]::Abs($o.x - $goal[0]) -le 20 -and ($v.rooms.Count -eq 0 -or $o.x -lt $v.rooms[0])) { $want += 1 + $o.again } }
        Check "${name}: $(Get-B $vm 'gl_n') to beat (within 20 tiles: $want)" ((Get-B $vm 'gl_n') -gt 0 -and (Get-B $vm 'gl_n') -eq $want)
        $n = Get-B $vm 'ob_n'
        Put $vm $lbl['ob_st'] ([byte[]](,2 * $n)); Put $vm $lbl['e_state'] ([byte[]](,0 * 16))
        Resume-Vice $vm
        Check "${name}: the gang beaten, it ends the level ($(if ($end -eq 4) { 'THE END' } else { 'LEVEL COMPLETE' }))" (Wait-Mem $vm $lbl['gstate'] $end 5)
    } finally { Stop-ViceMon $vm }
}
if ($fail) { "FAILED: $fail"; exit 1 }
'ALL PASSED'
