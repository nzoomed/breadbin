# sundown.ps1 - plays Sundown Gulch (games\sundown-gulch) in VICE: the title
# picture with the title song, the title, and in each level the jumps it is
# built around and the goal that ends it, locked until the ambush is beaten;
# a lamp post (a checkpoint); a chasm that costs a life; and
# screenshots (build\sundown-gulch\shot-*.png).
# Builds the game first (games\sundown-gulch\make.ps1); run build.ps1 before it.
param([int]$Port = 6520)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$out = Join-Path $root 'build\sundown-gulch'
. (Join-Path $PSScriptRoot 'vicemon.ps1')

& (Join-Path $root 'games\sundown-gulch\make.ps1')
if ($LASTEXITCODE) { exit 1 }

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
# The row the player stands in (-1: in the air)
function Get-Row($vm) {
    if (-not (Get-Mem $vm $lbl['on_ground'] 1 -Hold)[0]) { return -1 }
    $b = Get-Mem $vm $lbl['py'] 2 -Hold
    return ($b[0] + 256 * $b[1] + 20) / 16 - 1
}
# Jump (straight up, or with `bits` held too: 8 right) and land; returns the row then stood in
function Jump($vm, [int]$bits = 0, [int]$frames = 30) {
    Hold $vm (1 -bor $bits) $frames
    Hold $vm $bits (40 - $frames)
    Hold $vm 0 40
    return Get-Row $vm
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

"Sundown Gulch:"
# (from its disk: the title picture's bitmap is a file of its own there, TITLE)
$vm = Start-ViceMon "+drive8truedrive -trapdevice8 -busdevice8 -autostart `"$(Join-Path $out 'sundown-gulch.d64')`"" $Port
try {
    $shown = Stop-At $vm $pv['pv_fire'] 60
    Check 'the title picture shows' $shown
    if ($shown) {
        Check 'with the title song' ((Get-Mem $vm 0x7e0e 1 -Hold)[0] -ne 0)
        Resume-Vice $vm
        Start-Sleep -Milliseconds 500
        Save-Shot $vm "$out\shot-picture.png"
        Send-Input $vm $pv['pv_fire'] $pv['in'] 0
        Send-Input $vm $pv['pv_fire'] $pv['in'] 0x10
        Resume-Vice $vm
    }
    Check 'fire goes on to the title' (Wait-Mem $vm $lbl['gstate'] 1 30)
    Start-Sleep -Milliseconds 500
    Save-Shot $vm "$out\shot-title.png"
} finally { Stop-ViceMon $vm }

# Level 1, Main Street (level1.js): the saloon covers columns 32-41, its
# awning in row 7 and its roof's edge in row 4; the jail's door is column 163
$vm = Start-Game (New-GameAt 1 35 11 'saloon')
try {
    Check 'the game starts' ((Get-Mem $vm $lbl['gstate'] 1)[0] -eq 0)
    $h = Get-Mem $vm $lbl['hl_on'] 7
    Check ("hearts and shots: 3 hearts, 20 shots, at most 99, 15 from a box ($(($h | % { '{0:x2}' -f $_ }) -join ' '))") (
        $h[0] -eq 1 -and $h[1] -eq 3 -and $h[2] -eq 0x20 -and $h[3] -eq 0x99 -and $h[4] -eq 0x15 -and $h[5] -eq 3 -and $h[6] -eq 0x20)
    $gf = (Get-Mem $vm $lbl['et_flags'] 4) -join ' '
    Check "gunmen shoot back (flags $gf), every 60 steps ($((Get-Mem $vm $lbl['sh_every'] 1)[0]))" (
        ((Get-Mem $vm $lbl['et_flags'] 1)[0] -band 8) -and (Get-Mem $vm $lbl['sh_every'] 1)[0] -eq 60)
    Check "the star gives rapid fire (blocks flags $((Get-Mem $vm $lbl['bk_flags'] 1)[0]))" ((Get-Mem $vm $lbl['bk_flags'] 1)[0] -eq 2)
    Hold $vm 0 20
    $r = Jump $vm
    Check "Main Street: a jump from the street lands on the saloon's awning (row $r)" ($r -eq 8)
    Save-Shot $vm "$out\shot-1-awning.png"
    $r = Jump $vm
    Check "Main Street: a jump from the awning lands on its roof (row $r)" ($r -eq 5)
} finally { Stop-ViceMon $vm }

# GAME OVER on level 1: it is still in memory, so it starts again without loading.
# Its packed map reached past $4000 in the file, where the screens are by then, so
# it must not be copied from there a second time (0.2.1 did: the level came back empty)
$vm = Start-Game (New-GameAt 1 2 11 'again')
try {
    $b = [IO.File]::ReadAllBytes((Join-Path $out 'level-1.prg'))
    $at = $b[$lvAt + 26] + 256 * $b[$lvAt + 27]; $n = $b[$lvAt + 68] + 256 * $b[$lvAt + 69] - $at
    $want = [Convert]::ToBase64String($b, $lvAt + $at, $n)
    $md = Get-Mem $vm $lbl['mapdata'] 2; $md = $md[0] + 256 * $md[1]
    Check "the packed map, characters and sprites are in place ($n bytes)" ([Convert]::ToBase64String((Get-Mem $vm $md $n)) -eq $want)
    Set-Mem $vm $lbl['lives'] ([byte[]](1))
    Set-Mem $vm $lbl['py'] ([byte[]](0, 0x0f))                    # far below the map: falls out
    Check 'the last life lost: GAME OVER' (Wait-Mem $vm $lbl['gstate'] 3 10)
    Check 'then the title again' (Wait-Mem $vm $lbl['gstate'] 1 30)
    Start-Sleep -Milliseconds 500
    Check 'with the level still whole behind it' ([Convert]::ToBase64String((Get-Mem $vm $md $n)) -eq $want)
    Save-Shot $vm "$out\shot-again.png"
} finally { Stop-ViceMon $vm }

# Level 2, Red Rock Canyon (level2.js; its segments start at columns 0, 20, 36,
# 52, 75, 92, 110, 128, 152, 170): the great cliff's shelf is columns 57-58 in row 8
# and its top columns 59-69 in row 5; a chasm at columns 77-78
$vm = Start-Game (New-GameAt 2 57 10 'ledge' -NoEnemies)
try {
    Hold $vm 0 20
    $r = Jump $vm
    Check "Red Rock Canyon: a jump lands on the cliff's shelf (row $r)" ($r -eq 7)
    $r = Jump $vm 8 30
    Check "Red Rock Canyon: a jump to the right lands on the cliff's top (row $r)" ($r -eq 4)
    Save-Shot $vm "$out\shot-2-cliff.png"
} finally { Stop-ViceMon $vm }
$vm = Start-Game (New-GameAt 2 75 10 'chasm')
try {
    Hold $vm 0 20
    $lives = (Get-Mem $vm $lbl['lives'] 1 -Hold)[0]
    Hold $vm 8 25
    Hold $vm 0 150
    Check 'Red Rock Canyon: walking into a chasm costs a life' ((Get-Mem $vm $lbl['lives'] 1 -Hold)[0] -eq $lives - 1)
} finally { Stop-ViceMon $vm }

# Level 3, the Silver Mine (level3.js; segments at 0, 20, 36, 58, 76, 96, 120):
# a shaft at columns 22-33 with trestles, their decks in row 8, at columns 22-25 and 30-33
$vm = Start-Game (New-GameAt 3 21 10 'beam')
try {
    Hold $vm 0 20
    $r = Jump $vm 8 30
    Check "the Silver Mine: a jump lands on the trestle in the shaft (row $r)" ($r -eq 7)
    Save-Shot $vm "$out\shot-3-beam.png"
} finally { Stop-ViceMon $vm }

# Level 4, the Hideout (level4.js; segments at 0, 21, 39, 55, 73, 93, 119, 137):
# the first cabin's roof is columns 59-65 in row 8 (a gunman walks on it: without enemies)
$vm = Start-Game (New-GameAt 4 59 10 'roof' -NoEnemies)
try {
    Hold $vm 0 20
    $r = Jump $vm
    Check "the Hideout: a jump from the ground lands on a cabin's roof (row $r)" ($r -eq 7)
    Save-Shot $vm "$out\shot-4-roof.png"
} finally { Stop-ViceMon $vm }

# The ambushes keep coming (again, in level1.js to level4.js): 4 at a time. Every enemy of the gang (those starting from
# column a[2] to a[3]) that is seen is beaten (as if shot), one at a time, and the player walks on when none is: those that
# come back come in from off the screen, at once. A life lost brings them all back.
# a: level, the player's column, the gang's columns, its row; how many to beat in all, how many of them come back
foreach ($a in @(@(1, 150, 143, 171, 11, 12, 8, 'Main Street'), @(2, 185, 175, 203, 10, 14, 10, 'Red Rock Canyon'),
                 @(3, 138, 129, 153, 10, 16, 12, 'the Silver Mine'), @(4, 157, 137, 178, 10, 18, 14, 'the Hideout'))) {
    $vm = Start-Game (New-GameAt $a[0] $a[1] $a[4] "again$($a[0])")
    try {
        Hold $vm 0 10
        $n = (Get-Mem $vm $lbl['ob_n'] 1 -Hold)[0]
        $ol = Get-Mem $vm $lbl['ob_xl'] $n -Hold; $oh = Get-Mem $vm $lbl['ob_xh'] $n -Hold
        $gang = @(0..($n - 1) | Where-Object { $x = ($ol[$_] + 256 * $oh[$_]) / 16; $x -ge $a[2] -and $x -le $a[3] })
        $was = @{}; $down = @{}; $beaten = 0; $most = 0; $came = @(); $wait = 0; $last = @{}; $slow = 0; $idle = 0
        for ($t = 0; $t -lt 3000; $t++) {
            $idle++
            Hold $vm $(if ($idle -gt 60 -and $idle % 60 -lt 30) { 8 } else { 0 }) 1
            Put $vm $lbl['invul'] 200
            $st = Get-Mem $vm $lbl['e_state'] 16 -Hold; $eo = Get-Mem $vm $lbl['e_obj'] 16 -Hold
            $vis = @{}; $vn = (Get-Mem $vm $lbl['vis_n'] 1 -Hold)[0]; $ve = Get-Mem $vm $lbl['vis_e'] 16 -Hold      # (those on the screen)
            for ($i = 0; $i -lt $vn; $i++) { $vis[[int]$ve[$i]] = 1 }
            $now = @{}; foreach ($i in 0..15) { if ($st[$i] -eq 1 -and $gang -contains [int]$eo[$i]) { $now[[int]$eo[$i]] = $i } }
            if ($now.Count -gt $most) { $most = $now.Count }
            foreach ($o in $now.Keys) { if ($down[$o] -and -not $was.ContainsKey($o)) {                 # one is back: where, from the screen's left edge
                $down[$o] = 0; $i = $now[$o]
                $xl = (Get-Mem $vm ($lbl['e_xl'] + $i) 1 -Hold)[0]; $xh = (Get-Mem $vm ($lbl['e_xh'] + $i) 1 -Hold)[0]
                $cam = Get-Mem $vm $lbl['camx'] 2 -Hold
                if ($t - $last[$o] -gt $slow) { $slow = $t - $last[$o] }
                $came += $xl + 256 * $xh - $cam[0] - 256 * $cam[1]
            } }
            $was = $now
            if ($wait) { $wait--; continue }
            foreach ($o in $now.Keys) { $i = $now[$o]; if ($vis[$i]) {
                Put $vm ($lbl['e_timer'] + $i) 1; Put $vm ($lbl['e_state'] + $i) 2
                if ((Get-Mem $vm ($lbl['ob_t'] + $o) 1 -Hold)[0] -band 0x1c) { $last[$o] = $t; $down[$o] = 1 }      # (one that comes back)
                $beaten++; $wait = 30; $idle = 0; break
            } }
            if (@($gang | Where-Object { (Get-Mem $vm ($lbl['ob_st'] + $_) 1 -Hold)[0] -lt 2 }).Count -eq 0) { break }
        }
        Check "$($a[7]): the ambush has $($gang.Count) enemies at a time (at most $most near), $beaten in all, beaten in $t frames" ($gang.Count -eq 4 -and $most -le 4 -and $beaten -eq $a[5])
        Check "$($a[7]): the $($came.Count) that come back start off the screen ($($came -join ' ') from its left edge), at most $slow frames after they were beaten" (
            $came.Count -eq $a[6] -and -not ($came | Where-Object { $_ -gt -20 -and $_ -lt 320 }) -and $slow -le 40)
        if ($a[0] -eq 4) { Check "$($a[7]): they come from both sides" (@($came | Where-Object { $_ -lt 0 }).Count -ge 4 -and @($came | Where-Object { $_ -ge 320 }).Count -ge 4) }
        Set-Mem $vm $lbl['py'] ([byte[]](0, 0x0f))                # falls out: a life
        Hold $vm 0 150
        $left = 0; foreach ($i in $gang) { if ((Get-Mem $vm ($lbl['ob_st'] + $i) 1 -Hold)[0] -lt 2) { $left += 1 + (((Get-Mem $vm ($lbl['ob_t'] + $i) 1 -Hold)[0] -shr 2) -band 7) } }
        Check "$($a[7]): a life lost brings the whole ambush back ($left to beat)" ($left -eq $a[5])
    } finally { Stop-ViceMon $vm }
}

# each level's goal: the jail door, the stagecoach, the mine's gate, the cabin door,
# locked until the ambush is beaten (levels 1-3: LEVEL COMPLETE, gstate 2; the
# last: THE END, gstate 4). On the goal with the gang there, the level goes on;
# with every enemy beaten (as if shot), it ends.
foreach ($g in @(@(1, 163, 11, 'the jail door', 2, 12), @(2, 199, 10, 'the stagecoach', 2, 14), @(3, 149, 10, "the mine's gate", 2, 16), @(4, 168, 10, "the gang's cabin door", 4, 17))) {
    $vm = Start-Game (New-GameAt $g[0] $g[1] $g[2] "goal$($g[0])")
    try {
        $what = if ($g[4] -eq 4) { 'THE END' } else { 'LEVEL COMPLETE' }
        $held = -not (Wait-Mem $vm $lbl['gstate'] $g[4] 3)
        $n = (Get-Mem $vm $lbl['ob_n'] 1)[0]
        Check "level $($g[0]): $($g[3]) stays locked while the gang is there" $held
        Save-Shot $vm "$out\shot-$($g[0])-locked.png"
        if ($g[0] -in 1, 3, 4) {                                      # these also need the key
            Check "level $($g[0]): without the key the status bar asks for it, whoever is there" ((Get-Mem $vm $lbl['gl_msg'] 1)[0] -gt 0 -and (Get-Mem $vm $lbl['gl_n'] 1)[0] -eq 0)
            Set-Mem $vm $lbl['key_on'] ([byte[]](1))
            Start-Sleep -Milliseconds 2500
            Check "level $($g[0]): with the key it stays locked while the gang is there" ((Get-Mem $vm $lbl['gstate'] 1)[0] -eq 0)
            Save-Shot $vm "$out\shot-$($g[0])-locked2.png"
        }
        $m = (Get-Mem $vm $lbl['gl_msg'] 1)[0]; $left = (Get-Mem $vm $lbl['gl_n'] 1)[0]
        Check "level $($g[0]): and the status bar says how many are left ($left)" ($m -gt 0 -and $m -le 64 -and $left -eq $g[5])
        Get-Mem $vm $lbl['ob_st'] 1 -Hold | Out-Null
        Put $vm $lbl['ob_st'] ([byte[]](,2 * $n))
        Put $vm $lbl['e_state'] ([byte[]](,0 * 16))               # (and none in a slot)
        Resume-Vice $vm
        Check "level $($g[0]): the gang beaten, $($g[3]) ends the level ($what)" (Wait-Mem $vm $lbl['gstate'] $g[4] 5)
    } finally { Stop-ViceMon $vm }
}

# the saloon (level1.js): its door is column 36 of the street, and column 174 of the room
# from column 172 on; the key is upstairs, at column 193 in row 8
function Get-Word($vm, [string]$n) { $b = Get-Mem $vm $lbl[$n] 2 -Hold; return $b[0] + 256 * $b[1] }
function Put-At($vm, [int]$x, [int]$row) {
    $y = ($row + 1) * 16 - 20
    Put $vm $lbl['px'] ([byte[]](($x -band 255), ($x -shr 8)))
    Put $vm $lbl['py'] ([byte[]](($y -band 255), ($y -shr 8)))
}
$vm = Start-Game (New-GameAt 1 36 11 'saloon-door')
try {
    Hold $vm 0 5
    Hold $vm 1 12                                                 # (up held: in, not back out, and no jump)
    $x = Get-Word $vm 'px'; $r = Get-Row $vm
    Check "the saloon's door: up goes inside (x $x, row $r, camera $(Get-Word $vm 'camx'))" ($x -eq 174 * 16 + 2 -and $r -eq 11 -and (Get-Word $vm 'camx') -eq 172 * 16)
    Save-Shot $vm "$out\shot-1-inside.png"
    # (the street's last bandits stand at columns 169 and 171, just behind the room's left wall:
    # they must not wake up and show at the screen's edge - roadmap B8)
    $es = Get-Mem $vm $lbl['e_state'] 16 -Hold; $exl = Get-Mem $vm $lbl['e_xl'] 16 -Hold; $exh = Get-Mem $vm $lbl['e_xh'] 16 -Hold
    $out8 = @(); for ($i = 0; $i -lt 16; $i++) { $ex = $exl[$i] + 256 * $exh[$i]; if ($es[$i] -and $ex -lt 172 * 16) { $out8 += $ex } }
    Check "and no enemy outside the room is awake (outside: $($out8 -join ' '))" ($out8.Count -eq 0)
    $n = (Get-Mem $vm $lbl['ob_n'] 1 -Hold)[0]
    $st = (Get-Mem $vm $lbl['ob_st'] $n -Hold)
    Check "and the gang inside is there ($(($st | Select-Object -Last 4) -join ' '))" ($st[$n - 1] -eq 1)
    Put $vm ($lbl['ob_st'] + $n - 1) ([byte[]](2))                # one of them beaten
    Put $vm $lbl['e_state'] ([byte[]](,0 * 16))
    Hold $vm 4 40
    Check "the room's left wall stops the sheriff and the camera (x $(Get-Word $vm 'px'), camera $(Get-Word $vm 'camx'))" ((Get-Word $vm 'px') -ge 173 * 16 -and (Get-Word $vm 'camx') -eq 172 * 16)
    Put-At $vm (174 * 16) 11
    Hold $vm 0 3
    Hold $vm 1 2
    Hold $vm 0 6
    $x = Get-Word $vm 'px'
    Check "up at the door again: back in the street (x $x, camera $(Get-Word $vm 'camx'))" ($x -eq 36 * 16 + 2 -and (Get-Word $vm 'camx') -lt 36 * 16)
    Hold $vm 1 2
    Hold $vm 0 6
    Check 'and in once more: who was beaten stays so' ((Get-Mem $vm ($lbl['ob_st'] + $n - 1) 1 -Hold)[0] -eq 2 -and (Get-Word $vm 'px') -ge 172 * 16)
} finally { Stop-ViceMon $vm }
$vm = Start-Game (New-GameAt 1 36 11 'key' -NoEnemies)
try {
    Hold $vm 0 5
    Hold $vm 1 2
    Put-At $vm (183 * 16) 11
    Hold $vm 0 50
    $r = Jump $vm 8 30
    Check "the saloon: a jump from the floor lands upstairs (row $r)" ($r -eq 8)
    Check 'the sheriff has no key yet' ((Get-Mem $vm $lbl['key_on'] 1 -Hold)[0] -eq 0)
    Save-Shot $vm "$out\shot-1-upstairs.png"
    for ($i = 0; $i -lt 20 -and -not (Get-Mem $vm $lbl['key_on'] 1 -Hold)[0]; $i++) { Hold $vm 8 10 }
    Check 'walking right gets the key, and the status bar says so' ((Get-Mem $vm $lbl['key_on'] 1 -Hold)[0] -eq 1 -and (Get-Mem $vm $lbl['gl_msg'] 1 -Hold)[0] -gt 0)
    Hold $vm 0 4
    Save-Shot $vm "$out\shot-1-key.png"
    Hold $vm 0 80
    Put $vm $lbl['py'] ([byte[]](0x80, 0x03))                       # (fallen out of the map)
    Hold $vm 0 30
    Check "a life lost inside: the start in the street again, the key kept (x $(Get-Word $vm 'px'), camera $(Get-Word $vm 'camx'))" ((Get-Mem $vm $lbl['key_on'] 1 -Hold)[0] -eq 1 -and (Get-Word $vm 'px') -eq 36 * 16 -and (Get-Word $vm 'camx') -lt 36 * 16)
} finally { Stop-ViceMon $vm }

# the mine's side tunnel (level3.js): its mouth is column 110 of the hall, and column 156 of the
# room from column 154 on; the gate's key is on the scaffold there, at column 177 in row 7
$vm = Start-Game (New-GameAt 3 110 10 'side-tunnel' -NoEnemies)
try {
    Hold $vm 0 5
    Hold $vm 1 2
    Hold $vm 0 10
    $x = Get-Word $vm 'px'
    Check "the Silver Mine: up at the tunnel's mouth goes in (x $x, camera $(Get-Word $vm 'camx'))" ($x -eq 156 * 16 + 2 -and (Get-Word $vm 'camx') -eq 154 * 16)
    Save-Shot $vm "$out\shot-3-side.png"
    Put-At $vm (162 * 16) 10
    Hold $vm 0 20
    $r = Jump $vm 8 30
    Check "the side tunnel: a jump lands on its first trestle (row $r)" ($r -eq 7)
    Put-At $vm (175 * 16) 7
    Hold $vm 0 40
    Check 'no key yet' ((Get-Mem $vm $lbl['key_on'] 1 -Hold)[0] -eq 0)
    Save-Shot $vm "$out\shot-3-key.png"
    for ($i = 0; $i -lt 8 -and -not (Get-Mem $vm $lbl['key_on'] 1 -Hold)[0]; $i++) { Hold $vm 8 6 }
    Check 'walking right on the scaffold gets the key' ((Get-Mem $vm $lbl['key_on'] 1 -Hold)[0] -eq 1)
    Hold $vm 0 10
    Save-Shot $vm "$out\shot-3-taken.png"
    Put-At $vm (156 * 16) 10
    Hold $vm 0 5
    Hold $vm 1 2
    Hold $vm 0 6
    Check "and up at the mouth goes back to the hall (x $(Get-Word $vm 'px'))" ((Get-Word $vm 'px') -eq 110 * 16 + 2)
} finally { Stop-ViceMon $vm }

# the Hideout's open cabin (level4.js): its door is column 97, and column 182 of the room from column 179 on
$vm = Start-Game (New-GameAt 4 97 10 'cabin-door' -NoEnemies)
try {
    Hold $vm 0 5
    Save-Shot $vm "$out\shot-4-door.png"
    Hold $vm 1 2
    Hold $vm 0 10
    $x = Get-Word $vm 'px'
    Check "the Hideout: up at the open door goes into the cabin (x $x, camera $(Get-Word $vm 'camx'))" ($x -eq 182 * 16 + 2 -and (Get-Word $vm 'camx') -eq 179 * 16)
    Save-Shot $vm "$out\shot-4-inside.png"
    Put-At $vm (187 * 16) 10
    Hold $vm 0 40
    $r = Jump $vm 8 30
    Check "the cabin: a jump from the floor lands in the loft (row $r)" ($r -eq 7)
    Save-Shot $vm "$out\shot-4-loft.png"
    for ($i = 0; $i -lt 12 -and -not (Get-Mem $vm $lbl['key_on'] 1 -Hold)[0]; $i++) { Hold $vm 8 8 }
    Check 'walking right in the loft gets the key' ((Get-Mem $vm $lbl['key_on'] 1 -Hold)[0] -eq 1)
    foreach ($d in @(8, 'right'), @(4, 'left')) {
        Put-At $vm ($(if ($d[0] -eq 8) { 194 } else { 175 }) * 16) 10
        Hold $vm 0 5
        Hold $vm $d[0] 80
        Check "at the cabin's $($d[1]) end the floor goes on (x $(Get-Word $vm 'px'), row $(Get-Row $vm))" ((Get-Row $vm) -eq 10 -and (Get-Mem $vm $lbl['lives'] 1 -Hold)[0] -eq 3)
    }
    Put-At $vm (182 * 16) 10
    Hold $vm 0 5
    Hold $vm 1 2
    Hold $vm 0 6
    Check "and up at the door goes back out (x $(Get-Word $vm 'px'))" ((Get-Word $vm 'px') -eq 97 * 16 + 2)
} finally { Stop-ViceMon $vm }

# the sheriff's outline: hardware sprite 0, the only one that isn't multicolour, over his own sprite;
# it gives way when seven gunmen beside him need all eight; the gunmen walk in four frames
function Get-Ptr($vm, [int]$n) { (Get-Mem $vm (0x43f8 + $n) 1 -Hold)[0] }
foreach ($many in 1, 7) {
    $f = New-GameAt 1 4 10 'outline'
    $b = [IO.File]::ReadAllBytes($f)
    $o = $lvAt + $b[$lvAt + 28] + 256 * $b[$lvAt + 29]
    for ($i = 0; $i -lt $many; $i++) { $b[$o++] = 0; $b[$o++] = 8 + $i; $b[$o++] = 0; $b[$o++] = 10 }
    $b[$o] = 0xff
    $xs = $b[$lvAt + 86]
    [IO.File]::WriteAllBytes($f, $b)
    $vm = Start-Game $f
    try {
        Put $vm $lbl['invul'] ([byte[]](0))
        $seen = @{}; $outline = 0; $least = 99
        for ($i = 0; $i -lt 40; $i++) {
            Hold $vm 0 1
            if ($i -lt 4) { continue }
            foreach ($n in 1..7) { $seen[[int](Get-Ptr $vm $n)] = 1 }
            if ((Get-Mem $vm $lbl['d01c_show'] 1 -Hold)[0] -eq 0xfe) { $outline++ }
            $half = (Get-Mem $vm $lbl['show_half'] 1 -Hold)[0]
            $least = [Math]::Min($least, (Get-Mem $vm ($lbl['m_count'] + $half) 1 -Hold)[0])
        }
        if ($many -eq 1) {
            Check "the sheriff's outline is always there ($outline of 36 frames, sprite $(Get-Ptr $vm 0))" ($outline -eq 36 -and (Get-Ptr $vm 0) -eq $xs + 16)
            $walk = @($seen.Keys | ? { ($_ -ge 0x50 -and $_ -lt 0x50 + 16 -and ($_ -band 7) -lt 2) -or ($_ -ge $xs -and $_ -lt $xs + 16 -and (($_ - $xs) -band 7) -lt 2) })
            Check "a gunman walks in four frames ($(($walk | sort) -join ' '))" ($walk.Count -ge 4)
            Hold $vm 4 6
            Check "facing left, the outline does too (sprite $(Get-Ptr $vm 0))" ((Get-Ptr $vm 0) -ge $xs + 20)
            Save-Shot $vm "$out\shot-outline.png"
        } else {
            Check "seven gunmen at his height: the outline gives way ($outline frames), nobody is left out ($least sprites)" ($outline -le 2 -and $least -ge 8)
            Save-Shot $vm "$out\shot-crowd.png"
        }
    } finally { Stop-ViceMon $vm }
}

# a strongbox on a chain (level 3, column 42, row 7): bumped, its cartridges stand on it, in front of
# the chain; taken, the chain is whole again
$vm = Start-Game (New-GameAt 3 42 10 'chain' -NoEnemies)
try {
    function Get-Cells($vm, [int]$col, [int]$row) {                # a tile's characters and colours, in the map strips
        $o = @()
        foreach ($r in ($row * 2), ($row * 2 + 1)) {
            $a = (Get-Mem $vm ($lbl['maprow_lo'] + $r) 1 -Hold)[0] + 256 * (Get-Mem $vm ($lbl['maprow_hi'] + $r) 1 -Hold)[0] + (($col * 2) -band 63)
            $o += Get-Mem $vm (0x8000 + $a) 2 -Hold
            $o += Get-Mem $vm (256 * (Get-Mem $vm $lbl['colmap_hi'] 1 -Hold)[0] + $a) 2 -Hold
        }
        return $o -join ' '
    }
    Hold $vm 0 20
    $chain = Get-Cells $vm 42 6
    $null = Jump $vm
    $item = Get-Cells $vm 42 6
    Put-At $vm (42 * 16 + 2) 6
    Hold $vm 0 3
    $after = Get-Cells $vm 42 6
    $shots = '{0:x2}' -f (Get-Mem $vm $lbl['ammo'] 1 -Hold)[0]
    Check "a box on a chain: its cartridges taken ($shots shots), the chain is whole again" ($item -ne $chain -and $after -eq $chain -and $shots -eq '35')
    Save-Shot $vm "$out\shot-3-chain.png"
} finally { Stop-ViceMon $vm }

# the Hideout's far scenery (src/far.inc): the hills' pixels go half as far as the camera, the mountains' three
# quarters (so on the screen they move at half and a quarter of its speed), and the sky stays: on the screen it is always the map strips' columns 0-39, whatever the player does
$vm = Start-Game (New-GameAt 4 12 10 'far' -NoEnemies)
try {
    function Get-Layer($vm, [int]$at) {                             # a line of pixels, 96 of them
        $b = Get-Mem $vm $at 96 -Hold
        return -join (0..11 | % { [Convert]::ToString($b[$_ * 8], 2).PadLeft(8, '0') })
    }
    function Test-Turned([string]$was, [string]$now, [int]$by) {
        $by = ($by % 96 + 96) % 96
        return $now -eq $was.Substring(96 - $by) + $was.Substring(0, 96 - $by)
    }
    Hold $vm 0 10
    $ridge = Get-Layer $vm (0x4808 + 96 + 3); $mounts = Get-Layer $vm (0x4808 + 192 + 3); $from = Get-Word $vm 'camx'
    $far = 0; $wrong = 0; $sky = 0; $rows = 0; $tops = @{}
    # (the background is purple from the mountains' foot to under the ridge: no red there, but under it)
    $bands = @()
    function Test-Band([string]$png) {
        Add-Type -AssemblyName System.Drawing
        $bmp = New-Object Drawing.Bitmap $png
        $RED = [Drawing.Color]::FromArgb(175, 60, 88).ToArgb(); $PURPLE = [Drawing.Color]::FromArgb(170, 64, 245).ToArgb(); $BLACK = [Drawing.Color]::FromArgb(0, 0, 0).ToArgb()
        try {
            $left = [int](($bmp.Width - 320) / 2) + 8; $state = 0; $bad = 0; $n = 0
            for ($y = 0; $y -lt $bmp.Height; $y++) {
                $cols = @{}; for ($x = $left; $x -lt $left + 300; $x += 2) { $cols[$bmp.GetPixel($x, $y).ToArgb()]++ }
                $top = ($cols.GetEnumerator() | Sort-Object Value -Descending)[0]
                if ($state -eq 0 -and $top.Value -ge 140 -and $top.Key -eq $RED) { $state = 1 }                    # the red sky
                elseif ($state -eq 1 -and $top.Value -ge 140 -and $top.Key -eq $PURPLE) { $state = 2 }          # the band
                elseif ($state -eq 2) {
                    if ($top.Value -ge 140 -and $top.Key -eq $BLACK) { $state = 3; continue }
                    $n++; if ($cols.ContainsKey($RED)) { $bad++ }
                }
                elseif ($state -eq 3 -and $cols.ContainsKey($RED)) { $state = 4 }                                # red again under the ridge
            }
            return "$n lines" + $(if ($bad) { ", $bad with red" }) + $(if ($state -lt 4) { ' (no red under it)' })
        } finally { $bmp.Dispose() }
    }
    for ($i = 0; $i -lt 190; $i++) {
        Hold $vm $(if ($i -lt 60) { 8 } elseif ($i -lt 120) { 9 } else { 5 }) 1          # right; jumping; jumping back
        $cam = Get-Word $vm 'camx'
        if (-not (Test-Turned $ridge (Get-Layer $vm (0x4808 + 96 + 3)) (($cam -shr 1) - ($from -shr 1)))) { $wrong++ }
        if (-not (Test-Turned $mounts (Get-Layer $vm (0x4808 + 192 + 3)) (($cam - ($cam -shr 2)) - ($from - ($from -shr 2))))) { $wrong++ }
        if ($cam -gt $far) { $far = $cam }
        if ($i -eq 30 -or $i -eq 75) { Save-Shot $vm "$out\shot-4-band.png"; $bands += Test-Band "$out\shot-4-band.png" }
        # the screen being shown next, and the colours once they are done
        $cy = (Get-Mem $vm $lbl['cy'] 1 -Hold)[0]; $tops["$cy"] = 1
        $scr = $(if ((Get-Mem $vm $lbl['back_hi'] 1 -Hold)[0] -eq 0x40) { 0x4400 } else { 0x4000 })
        $done = (Get-Mem $vm $lbl['colour_pending'] 1 -Hold)[0] -eq 0
        for ($r = 0; $cy + $r -lt 9; $r++) {
            $rows++
            $want = Get-Mem $vm (0x8000 + ($cy + $r) * 104) 40 -Hold; $got = Get-Mem $vm ($scr + $r * 40) 40 -Hold
            if (($want -join ' ') -ne ($got -join ' ')) { $sky++ }
            if ($done) {
                $want = Get-Mem $vm (256 * (Get-Mem $vm $lbl['colmap_hi'] 1 -Hold)[0] + ($cy + $r) * 104) 40 -Hold; $got = Get-Mem $vm (0xd800 + $r * 40) 40 -Hold
                if ((($want | % { $_ -band 15 }) -join ' ') -ne (($got | % { $_ -band 15 }) -join ' ')) { $sky++ }
            }
        }
    }
    Check "the hills move at half the camera's speed, the mountains a quarter (camera $from to $far, $wrong wrong)" ($far -gt $from + 80 -and $wrong -eq 0)
    Check "the background is purple behind the pines, standing and jumping ($($bands -join '; '))" (($bands | ? { $_ -match '^(1[2-9]|2[0-9]) lines$' }).Count -eq 2)
    Check "the sky stands still ($rows rows, the top at rows $(($tops.Keys | Sort-Object) -join ', '); $sky wrong)" ($rows -gt 200 -and $sky -eq 0)
    Hold $vm 0 30
    Save-Shot $vm "$out\shot-4-ridge.png"
} finally { Stop-ViceMon $vm }

# cartridges taken after a checkpoint are there again after a life lost (level 3: the lamp post at
# column 97, the cartridges at 99), and stay where they are while the sheriff has 99 shots
$vm = Start-Game (New-GameAt 3 95 10 'again' -NoEnemies)
try {
    function Get-Ammo { '{0:x2}' -f (Get-Mem $vm $lbl['ammo'] 1 -Hold)[0] }
    Hold $vm 0 10
    Put $vm $lbl['ammo'] ([byte[]](0x25))
    Hold $vm 8 70
    Check "past the lamp post, the cartridges are taken (25 -> $(Get-Ammo) shots)" ((Get-Ammo) -eq '40')
    Put $vm $lbl['ammo'] ([byte[]](0x03))
    Put $vm $lbl['py'] ([byte[]](0x80, 0x03))                       # (fallen out of the map)
    Hold $vm 0 30
    Check "a life lost: the shots there were at the lamp post ($(Get-Ammo))" ((Get-Ammo) -eq '25' -and (Get-Word $vm 'px') -eq 97 * 16)
    Put $vm $lbl['ammo'] ([byte[]](0x99))
    Hold $vm 8 50
    Check "with 99 shots they stay there ($(Get-Ammo))" ((Get-Ammo) -eq '99' -and (Get-Word $vm 'px') -gt 100 * 16)
    Put $vm $lbl['ammo'] ([byte[]](0x10))
    Hold $vm 4 50
    Check "and with 10 they are taken again ($(Get-Ammo))" ((Get-Ammo) -eq '25')
} finally { Stop-ViceMon $vm }

# a checkpoint: Main Street's first lamp post (column 48); walking past it makes
# it where the sheriff starts again, and a life lost starts him there
$vm = Start-Game (New-GameAt 1 44 11 'lamp' -NoEnemies)
# its 8 cells' colours in the colour map strip, and in the colour RAM shown
function Get-Lamp($vm) {
    $hi = (Get-Mem $vm $lbl['colmap_hi'] 1 -Hold)[0]; $cx = [math]::Floor((Get-Word $vm 'camx') / 8); $cy = (Get-Mem $vm $lbl['cy'] 1 -Hold)[0]
    return (@(foreach ($r in 20, 21, 22, 23) { foreach ($c in 96, 97) {
        (Get-Mem $vm ($hi * 256 + $r * 104 + ($c -band 63)) 1 -Hold)[0] -band 15
        (Get-Mem $vm (0xd800 + ($r - $cy) * 40 + $c - $cx) 1 -Hold)[0] -band 15 } }) -join ' ')
}
try {
    Hold $vm 0 20
    $dark = Get-Lamp $vm
    Hold $vm 8 60
    Hold $vm 0 10
    $s = Get-Mem $vm $lbl['lv_start_x'] 2 -Hold
    Check "Main Street: walking past a lamp post makes it the start ($($s[0] + 256 * $s[1]))" (($s[0] + 256 * $s[1]) -eq 48 * 16)
    $lit = Get-Lamp $vm
    Check "and lights it: blue, then yellow ($dark -> $lit)" ($dark -eq ((,14 * 16) -join ' ') -and $lit -eq ((,15 * 16) -join ' '))
    Save-Shot $vm "$out\shot-1-lamp.png"
    Hold $vm 8 40
    Put $vm $lbl['py'] ([byte[]](0x80, 0x03))                       # (fallen out of the map)
    Hold $vm 0 30
    $p = Get-Mem $vm $lbl['px'] 2 -Hold
    Check "a life lost: the sheriff starts again at the lamp post (x $($p[0] + 256 * $p[1]))" (($p[0] + 256 * $p[1]) -eq 48 * 16)
    $lit = Get-Lamp $vm
    Check "and it is still lit ($lit)" ($lit -eq ((,15 * 16) -join ' '))
} finally { Stop-ViceMon $vm }

# boxes of cartridges on the ground: walked into, 15 more shots
foreach ($a in @(@(1, 4, 11), @(1, 135, 11), @(2, 105, 10), @(2, 170, 10), @(3, 96, 10), @(3, 118, 10), @(4, 42, 10), @(4, 99, 10), @(4, 137, 10))) {
    $vm = Start-Game (New-GameAt $a[0] $a[1] $a[2] 'ammo' -NoEnemies)
    try {
        Hold $vm 0 20
        Hold $vm 8 60
        $n = (Get-Mem $vm $lbl['ammo'] 1 -Hold)[0]
        Check ("level $($a[0]): walking right from column $($a[1]) picks up cartridges (20 -> {0:x2} shots)" -f $n) ($n -eq 0x35)
        if ($a[1] -eq 4) { Save-Shot $vm "$out\shot-1-ammo.png" }
    } finally { Stop-ViceMon $vm }
}

# Red Rock Canyon's high places (once out of reach: reach.js checks them all when
# the game is made): the cartridges over the rope bridge, and those on top of the terraces
$vm = Start-Game (New-GameAt 2 26 7 'sky' -NoEnemies)
try {
    Hold $vm 0 20
    $r = Jump $vm
    $n = (Get-Mem $vm $lbl['ammo'] 1 -Hold)[0]
    Check ("Red Rock Canyon: a jump from the rope bridge gets the cartridges over it ({0:x2} shots)" -f $n) ($n -eq 0x35)
} finally { Stop-ViceMon $vm }
$vm = Start-Game (New-GameAt 2 131 10 'ledges' -NoEnemies)
try {
    Hold $vm 0 20
    $r1 = Jump $vm 8 30
    $r2 = Jump $vm 8 30
    Save-Shot $vm "$out\shot-2-ledge.png"
    Hold $vm 8 30
    $n = (Get-Mem $vm $lbl['ammo'] 1 -Hold)[0]
    Check ("Red Rock Canyon: from the ground to a terrace (row $r1), to the top (row $r2), and its cartridges ({0:x2} shots)" -f $n) (
        $r1 -eq 7 -and $r2 -eq 4 -and $n -ge 0x35)
} finally { Stop-ViceMon $vm }

# a look at a few places in each level
foreach ($s in @(@(1, 2, 11, 'start'), @(1, 146, 11, 'ambush'), @(1, 28, 11, 'alley'), @(1, 60, 11, 'bank'), @(1, 90, 11, 'hotel'), @(1, 124, 11, 'tower'), @(1, 160, 11, 'jail'), @(2, 2, 10, 'canyon'), @(2, 23, 7, 'bridge'), @(2, 72, 10, 'pillars'), @(2, 98, 10, 'wagon'), @(2, 157, 10, 'lookout'),
                 @(3, 2, 10, 'mine'), @(3, 18, 10, 'shaft'), @(3, 46, 10, 'rails'), @(3, 64, 10, 'tunnel'), @(3, 98, 10, 'hall'), @(3, 136, 10, 'gate'),
                 @(4, 2, 10, 'trail'), @(4, 24, 10, 'ravine'), @(4, 56, 10, 'cabin'), @(4, 76, 10, 'tower'), @(4, 100, 10, 'hoist'), @(4, 150, 10, 'hideout'))) {
    $vm = Start-Game (New-GameAt $s[0] $s[1] $s[2] $s[3])
    try {
        Start-Sleep -Milliseconds 1200
        Save-Shot $vm "$out\shot-$($s[0])-$($s[3]).png"
    } finally { Stop-ViceMon $vm }
}
Remove-Item "$out\test-*.prg"

if ($fail) { "FAILED: $fail"; exit 1 }
'ALL PASSED'
