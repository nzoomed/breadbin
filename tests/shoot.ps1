# shoot.ps1 - the player's shots (src/shots.inc), run in VICE: a build with
# shooting on (.\build.ps1 -Shoot: the test level's shooting section, speed 4,
# range 40 frames, 2 shots at once, the hopper beaten by 3 hits, the others by 1). Builds it, tests, and
# builds the normal engine again. A screenshot goes to build\shoot.png.
param([int]$Port = 6517)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$build = Join-Path $root 'build'
. (Join-Path $PSScriptRoot 'vicemon.ps1')

& "$root\build.ps1" -Shoot | Out-Null
if ($LASTEXITCODE) { throw 'the build failed' }
if ($LASTEXITCODE) { 'the build with -Shoot failed'; exit 1 }
$lbl = @{}
foreach ($l in Get-Content (Join-Path $build 'engine.lbl')) {
    $q = $l.Split(' '); if ($q.Count -ge 3) { $lbl[$q[2].TrimStart('.')] = [Convert]::ToInt32($q[1], 16) }
}
$fail = 0
function Check([string]$what, [bool]$ok) {
    if ($ok) { "  ok    $what" } else { "  FAIL  $what"; $script:fail++ }
}
# Frame by frame: VICE stays stopped at the start of a frame's game logic while
# the test reads and writes (Get-Mem -Hold, Put), and Step runs one frame on.
function Put($vm, [int]$addr, [byte[]]$bytes) {
    $end = $addr + $bytes.Length - 1
    $null = Send-Cmd $vm 0x02 ([byte[]](0, ($addr -band 255), ($addr -shr 8), ($end -band 255), ($end -shr 8), 0, 0, 0) + $bytes)
}
function Get-B($vm, [string]$name, [int]$i = 0) { (Get-Mem $vm ($lbl[$name] + $i) 1 -Hold)[0] }
function Get-W($vm, [string]$name) { $b = Get-Mem $vm $lbl[$name] 2 -Hold; $b[0] + 256 * $b[1] }
function Set-B($vm, [string]$name, [int]$i, [int]$v) { Put $vm ($lbl[$name] + $i) ([byte[]]($v -band 255)) }
# one frame of input (1 up, 16 fire): runs to the next frame's game logic and sets what it read
function Step($vm, [int]$bits = 0) {
    if (-not (Stop-At $vm $lbl['game_logic'])) { throw 'the game did not reach its logic' }
    Put $vm $lbl['joy'] ([byte[]]((-bnot $bits) -band 255))
}
function Get-ShotX($vm, [int]$i) { (Get-B $vm 'sh_xl' $i) + 256 * (Get-B $vm 'sh_xh' $i) }
function Get-Shots($vm) { (Get-B $vm 'sh_st' 0) + (Get-B $vm 'sh_st' 1) + (Get-B $vm 'sh_st' 2) }
# enemy slot e: alive and on the screen, its top-left at (x, y)
function Set-Enemy($vm, [int]$e, [int]$x, [int]$y) {
    foreach ($t in @(@('e_type', 0), @('e_xl', ($x -band 255)), @('e_xh', ($x -shr 8)), @('e_yl', ($y -band 255)),
            @('e_yh', ($y -shr 8)), @('e_vx', 0), @('e_vy', 0), @('e_hits', 0), @('e_flash', 0),
            @('e_act', 1), @('e_state', 1))) { Set-B $vm $t[0] $e $t[1] }
}
function Clear-Enemies($vm) { Put $vm $lbl['e_state'] ([byte[]](,0 * 16)) }

$vm = Start-ViceMon "-autostartprgmode 1 -autostart `"$build\engine.prg`"" $Port
try {
    Check 'the title shows' (Wait-Mem $vm $lbl['gstate'] 1 30)
    Check 'fire jumps no more: only up (sh_jmask 1)' ((Get-B $vm 'sh_jmask') -eq 1)
    Check ('the level''s settings: 4 pixels a frame ($0400: ${0:x4}), range 40, 2 at once, yellow' -f (Get-W $vm 'sh_vl')) (
        (Get-W $vm 'sh_vl') -eq 0x400 -and (Get-B $vm 'sh_range') -eq 40 -and (Get-B $vm 'sh_n') -eq 2 -and (Get-B $vm 'sh_col') -eq 7)
    Step $vm 16
    Step $vm 16
    Check 'fire starts the game' ((Get-B $vm 'gstate') -eq 0)
    Clear-Enemies $vm
    for ($i = 0; $i -lt 60; $i++) { Step $vm 16 }                 # held: the player lands, nothing shot
    Check 'the press that started the game does not shoot' ((Get-Shots $vm) -eq 0)
    Check 'the player stands (fire held does not jump)' ((Get-B $vm 'on_ground') -eq 1)

    # a new press: a shot from the player's right side, 4 pixels a frame
    Step $vm 0
    Step $vm 16                                                   # (pressed: shot at this frame's logic)
    Step $vm 16
    $px = Get-W $vm 'px'; $py = Get-W $vm 'py'
    $x1 = Get-ShotX $vm 0
    Step $vm 16
    $x2 = Get-ShotX $vm 0
    Check "a new press shoots: shot 0 at x $x1 (player at $px)" ((Get-B $vm 'sh_st' 0) -eq 1 -and (Get-B $vm 'sh_dir' 0) -eq 0 -and
        $x1 -gt $px -and $x1 -le $px + 12 + 8)
    Check "it flies 4 pixels a frame ($x1 -> $x2)" ($x2 - $x1 -eq 4)
    Check 'its y is the middle of the player' ((Get-B $vm 'sh_yl' 0) -eq (($py + 8) -band 255))
    Check 'and its map row is that of its middle' ((Get-B $vm 'sh_row' 0) -eq (($py + 10) -shr 3))
    Check 'the player did not jump' ((Get-B $vm 'on_ground') -eq 1)
    Step $vm 0
    Step $vm 16
    Step $vm 0
    Step $vm 16                                                   # a third press: 2 shots at most
    Check "two shots in the air, the third press ignored ($(Get-Shots $vm))" ((Get-Shots $vm) -eq 2)
    Start-Sleep -Milliseconds 100
    Save-Shot $vm "$build\shoot.png"
    for ($i = 0; $i -lt 45; $i++) { Step $vm 0 }
    Check 'after their range (or the screen edge) they are gone' ((Get-Shots $vm) -eq 0)

    # up jumps
    Step $vm 1
    Step $vm 1
    Check 'up jumps' ((Get-B $vm 'on_ground') -eq 0)
    for ($i = 0; $i -lt 80; $i++) { Step $vm 0 }
    $px = Get-W $vm 'px'; $py = Get-W $vm 'py'

    # a solid cell stops a shot: one put in the ground under the player, one in the air
    Set-B $vm 'sh_xl' 0 ($px -band 255); Set-B $vm 'sh_xh' 0 ($px -shr 8)
    Set-B $vm 'sh_yl' 0 (($py + 22) -band 255); Set-B $vm 'sh_yh' 0 (($py + 22) -shr 8)
    Set-B $vm 'sh_xl' 1 ($px -band 255); Set-B $vm 'sh_xh' 1 ($px -shr 8)
    Set-B $vm 'sh_yl' 1 (($py - 8) -band 255); Set-B $vm 'sh_yh' 1 (($py - 8) -shr 8)
    Set-B $vm 'sh_row' 0 (($py + 24) -shr 3); Set-B $vm 'sh_row' 1 (($py - 6) -shr 3)
    foreach ($i in 0, 1) { Set-B $vm 'sh_dir' $i 0; Set-B $vm 'sh_life' $i 30; Set-B $vm 'sh_st' $i 1 }
    Step $vm 0
    Step $vm 0
    Check 'a shot in the ground is gone, one in the air flies on' ((Get-B $vm 'sh_st' 0) -eq 0 -and (Get-B $vm 'sh_st' 1) -eq 1)
    for ($i = 0; $i -lt 45; $i++) { Step $vm 0 }

    # an enemy 40 pixels to the right: one hit beats it, with its score
    $score = Get-Mem $vm $lbl['score'] 3 -Hold
    Clear-Enemies $vm
    Set-Enemy $vm 0 ($px + 40) ($py + 4)
    Set-B $vm 'facing' 0 0
    Step $vm 16
    for ($i = 0; $i -lt 12; $i++) { Step $vm 0 }
    $score2 = Get-Mem $vm $lbl['score'] 3 -Hold
    Check "one hit squashes it (state $(Get-B $vm 'e_state' 0))" ((Get-B $vm 'e_state' 0) -eq 2)
    Check 'the shot is spent' ((Get-Shots $vm) -eq 0)
    Check ("the score goes up ({0} -> {1})" -f (($score[2..0] | % { '{0:x2}' -f $_ }) -join ''), (($score2[2..0] | % { '{0:x2}' -f $_ }) -join '')) (
        ($score2[2] * 65536 + $score2[1] * 256 + $score2[0]) -gt ($score[2] * 65536 + $score[1] * 256 + $score[0]))

    # an enemy type that takes 3 hits: white after the first two
    for ($i = 0; $i -lt 40; $i++) { Step $vm 0 }
    Clear-Enemies $vm
    Set-B $vm 'et_hits' 0 3
    Set-Enemy $vm 1 ($px + 40) ($py + 4)
    $seen = @()
    foreach ($n in 1, 2, 3) {
        Step $vm 16
        $flash = $false
        for ($i = 0; $i -lt 14; $i++) { Step $vm 0; if ((Get-B $vm 'e_flash' 1) -gt 0) { $flash = $true } }
        $seen += "{0}:{1}{2}" -f (Get-B $vm 'e_hits' 1), (Get-B $vm 'e_state' 1), $(if ($flash) { 'w' } else { '' })
        Set-B $vm 'e_xl' 1 (($px + 40) -band 255); Set-B $vm 'e_xh' 1 (($px + 40) -shr 8)
        Set-B $vm 'e_yl' 1 (($py + 4) -band 255); Set-B $vm 'e_yh' 1 (($py + 4) -shr 8)
    }
    Check "three hits: white after each of the first two, squashed by the third ($($seen -join ' '))" (
        ($seen -join ' ') -eq '1:1w 2:1w 3:2')

    # a type that can't be shot stops the shot
    for ($i = 0; $i -lt 40; $i++) { Step $vm 0 }
    Clear-Enemies $vm
    Set-B $vm 'et_hits' 0 0
    Set-Enemy $vm 2 ($px + 40) ($py + 4)
    Step $vm 16
    for ($i = 0; $i -lt 12; $i++) { Step $vm 0 }
    Check 'a type that cannot be shot stops the shot and stays' ((Get-Shots $vm) -eq 0 -and (Get-B $vm 'e_state' 2) -eq 1 -and (Get-B $vm 'e_hits' 2) -eq 0)

    # shooting only after the power-up (blocks.inc: the level's BKF_POWER_SHOOT)
    Clear-Enemies $vm
    for ($i = 0; $i -lt 40; $i++) { Step $vm 0 }
    Set-B $vm 'bk_flags' 0 1
    Set-B $vm 'pw_on' 0 0
    Step $vm 16
    for ($i = 0; $i -lt 3; $i++) { Step $vm 0 }
    Check 'shooting after the power-up: without it fire does nothing' ((Get-Shots $vm) -eq 0)
    Set-B $vm 'pw_on' 0 1
    Step $vm 16
    Step $vm 0
    Check 'with it, fire shoots' ((Get-Shots $vm) -eq 1)

    # rapid fire with the power-up (BKF_POWER_RAPID): fire held shoots every 8 frames
    for ($i = 0; $i -lt 50; $i++) { Step $vm 0 }
    Set-B $vm 'bk_flags' 0 2
    Set-B $vm 'pw_on' 0 0
    for ($i = 0; $i -lt 10; $i++) { Step $vm 16 }
    $n1 = Get-Shots $vm
    Step $vm 0
    for ($i = 0; $i -lt 50; $i++) { Step $vm 0 }
    Set-B $vm 'pw_on' 0 1
    for ($i = 0; $i -lt 10; $i++) { Step $vm 16 }
    $n2 = Get-Shots $vm
    Check "rapid fire: fire held 10 frames shoots once without the power-up ($n1), every 8 frames with it ($n2)" ($n1 -eq 1 -and $n2 -eq 2)
    Step $vm 0
    Resume-Vice $vm
} finally { Stop-ViceMon $vm }

# NTSC (60 frames a second): 5/6 of the speed, 4 x 256 x 5 / 6 = 853 ($0355);
# a shot then flies 10 pixels in 3 frames, as on PAL 4 x 2.5 frames
$vm = Start-ViceMon "-ntsc -autostartprgmode 1 -autostart `"$build\engine.prg`"" $Port
try {
    Check 'NTSC: the title shows' (Wait-Mem $vm $lbl['gstate'] 1 30)
    Check ('NTSC: the machine is told apart (ntsc {0})' -f (Get-B $vm 'ntsc')) ((Get-B $vm 'ntsc') -ne 0)
    Check ('NTSC: 5/6 of the speed ($0355: ${0:x4})' -f (Get-W $vm 'sh_vl')) ((Get-W $vm 'sh_vl') -eq 0x355)
    Step $vm 16
    Step $vm 16
    Clear-Enemies $vm
    for ($i = 0; $i -lt 60; $i++) { Step $vm 16 }
    Step $vm 0
    Step $vm 16
    Step $vm 16
    $x0 = Get-ShotX $vm 0
    for ($i = 0; $i -lt 3; $i++) { Step $vm 16 }
    $x1 = Get-ShotX $vm 0
    Check "NTSC: a shot flies 10 pixels in 3 frames ($x0 -> $x1)" ((Get-Shots $vm) -ge 1 -and $x1 - $x0 -ge 9 -and $x1 - $x0 -le 10)
    Resume-Vice $vm
} finally { Stop-ViceMon $vm }

# A level made by the editor with shooting on (tests\editor_roundtrip.ps1 writes
# it: the crowded long level, the -Shoot settings, one hit for every type). It
# starts playing at once; a press shoots with the editor's ball.
$made = Join-Path $build 'measure-crowdshoot.bin'
if (-not (Test-Path $made)) {
    "  FAIL  no $made (run tests\editor_roundtrip.ps1 first)"; $fail++
} else {
    & "$root\build.ps1" -LevelBin $made | Out-Null
    if ($LASTEXITCODE) { throw 'the build failed' }
    if ($LASTEXITCODE) { 'the build with the editor''s level failed'; exit 1 }
    $vm = Start-ViceMon "-autostartprgmode 1 -autostart `"$build\engine.prg`"" $Port
    try {
        Check 'editor level: set up, shooting on, playing at once' ((Wait-Mem $vm $lbl['sh_on'] 1 30) -and (Get-B $vm 'gstate') -eq 0)
        Check ('editor level: shooting on with its settings ({0} {1:x4} {2} {3} {4}; hits {5})' -f (Get-B $vm 'sh_on'), (Get-W $vm 'sh_vl'),
                (Get-B $vm 'sh_range'), (Get-B $vm 'sh_n'), (Get-B $vm 'sh_col'), ((0..3 | ForEach-Object { Get-B $vm 'et_hits' $_ }) -join ',')) (
            (Get-B $vm 'sh_on') -eq 1 -and (Get-W $vm 'sh_vl') -eq 0x400 -and (Get-B $vm 'sh_range') -eq 40 -and
            (Get-B $vm 'sh_n') -eq 2 -and (Get-B $vm 'sh_col') -eq 7 -and (Get-B $vm 'sh_jmask') -eq 1)
        $art = Get-Mem $vm 0x53c0 12 -Hold                     # SPR_SHOT (src\engine.inc)
        Check ('editor level: the shot''s picture ({0})' -f (($art | ForEach-Object { '{0:x2}' -f $_ }) -join ' ')) (
            ($art -join ',') -eq '40,0,0,170,0,0,170,0,0,40,0,0')
        for ($i = 0; $i -lt 5; $i++) { Step $vm 0 }
        Step $vm 16
        Step $vm 16
        Check 'editor level: a press shoots' ((Get-Shots $vm) -eq 1)
        Resume-Vice $vm
    } finally { Stop-ViceMon $vm }
}

& "$root\build.ps1" | Out-Null
if ($LASTEXITCODE) { throw 'the build failed' }
if ($fail) { "$fail check(s) failed"; exit 1 }
'all shooting checks passed'
