# eshots.ps1 - enemies that shoot back (src/shots.inc: e_gun, sh_player), run
# in VICE frame by frame on the test level built with shooting and hearts
# (.\build.ps1 -Shoot -Health: 2 shots of the player's at once, so enemies
# have slots 2 and 3; an enemy shoots every 40 of its steps). Enemy type 0 is
# made a shooter that stands still: it shoots when the player is in front of
# it at its height, at half the player's shots' speed; the shot takes a heart;
# not facing the player, or the player high above, no shot; the time between
# its shots; one coming onto the screen waits. Builds the normal engine again
# at the end. A screenshot goes to build\eshots.png.
#   .\tests\eshots.ps1
param([int]$Port = 6522)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$build = Join-Path $root 'build'
. (Join-Path $PSScriptRoot 'vicemon.ps1')

& "$root\build.ps1" -Shoot -Health | Out-Null
if ($LASTEXITCODE) { throw 'the build failed' }
if ($LASTEXITCODE) { 'the build with -Shoot -Health failed'; exit 1 }
$lbl = @{}
foreach ($l in Get-Content (Join-Path $build 'engine.lbl')) {
    $q = $l.Split(' '); if ($q.Count -ge 3) { $lbl[$q[2].TrimStart('.')] = [Convert]::ToInt32($q[1], 16) }
}
$fail = 0
function Check([string]$what, [bool]$ok) {
    if ($ok) { "  ok    $what" } else { "  FAIL  $what"; $script:fail++ }
}
function Put($vm, [int]$addr, [byte[]]$bytes) {
    $end = $addr + $bytes.Length - 1
    $null = Send-Cmd $vm 0x02 ([byte[]](0, ($addr -band 255), ($addr -shr 8), ($end -band 255), ($end -shr 8), 0, 0, 0) + $bytes)
}
function Get-B($vm, [string]$name, [int]$i = 0) { (Get-Mem $vm ($lbl[$name] + $i) 1 -Hold)[0] }
function Set-B($vm, [string]$name, [int]$i, [int]$v) { Put $vm ($lbl[$name] + $i) ([byte[]]($v -band 255)) }
function Get-W($vm, [string]$name) { $b = Get-Mem $vm $lbl[$name] 2 -Hold; $b[0] + 256 * $b[1] }
function Set-W($vm, [string]$name, [int]$v) { Put $vm $lbl[$name] ([byte[]](($v -band 255), (($v -shr 8) -band 255))) }
function Step($vm, [int]$bits = 0) {
    if (-not (Stop-At $vm $lbl['game_logic'])) { throw 'the game did not reach its logic' }
    Put $vm $lbl['joy'] ([byte[]]((-bnot $bits) -band 255))
}
function Steps($vm, [int]$n, [int]$bits = 0) { for ($i = 0; $i -lt $n; $i++) { Step $vm $bits } }
function Get-Shots($vm) { (Get-B $vm 'sh_st' 0) + (Get-B $vm 'sh_st' 1) + (Get-B $vm 'sh_st' 2) }
# no enemies, and none of the level's comes back (every one in its list gone)
function Clear-Enemies($vm) {
    Put $vm $lbl['e_state'] ([byte[]](,0 * 16))
    Put $vm $lbl['ob_st'] ([byte[]](,2 * (Get-B $vm 'ob_n')))
}
# enemy slot e: alive and on the screen, its top-left at (x, y)
function Set-Enemy($vm, [int]$e, [int]$x, [int]$y) {
    foreach ($t in @(@('e_type', 0), @('e_xl', ($x -band 255)), @('e_xh', ($x -shr 8)), @('e_yl', ($y -band 255)),
            @('e_yh', ($y -shr 8)), @('e_vx', 0), @('e_vy', 0), @('e_hits', 0), @('e_flash', 0),
            @('e_act', 1), @('e_state', 1))) { Set-B $vm $t[0] $e $t[1] }
}
# an enemy on the player for 3 frames (it touches once it has been drawn), then gone
# the enemies' shot slots (2, 3): which are flying
function Enemy-Shots($vm) { (Get-B $vm 'sh_st' 2) + (Get-B $vm 'sh_st' 3) }
function Shot-X($vm, [int]$i) { (Get-B $vm 'sh_xl' $i) + 256 * (Get-B $vm 'sh_xh' $i) }
# the shooter: enemy 0, d pixels right of the player (left if negative), on the
# player's ground, facing dir (0 right, 1 left)
function Shooter($vm, [int]$d, [int]$dir, [int]$wait = 0) {
    Set-Enemy $vm 0 ((Get-W $vm 'px') + $d) ((Get-W $vm 'py') + 4)
    Set-B $vm 'e_dir' 0 $dir
    Set-B $vm 'eg_t' 0 $wait
}
# frames until an enemy shot flies (at most n); -1 none
function Until-Shot($vm, [int]$n) {
    for ($f = 1; $f -le $n; $f++) { Step $vm 0; if ((Enemy-Shots $vm) -gt 0) { return $f } }
    -1
}

$vm = Start-ViceMon "-autostartprgmode 1 -autostart `"$build\engine.prg`"" $Port
try {
    Check 'the title shows' (Wait-Mem $vm $lbl['gstate'] 1 30)
    Check "the level's shooting: enemies every 40 steps, 2 shots of the player's" ((Get-B $vm 'sh_every') -eq 40 -and (Get-B $vm 'sh_n') -eq 2)
    Step $vm 16
    Step $vm 16
    Clear-Enemies $vm
    Steps $vm 60
    Check 'the game runs, the player stands' ((Get-B $vm 'gstate') -eq 0 -and (Get-B $vm 'on_ground') -eq 1)
    Set-B $vm 'et_flags' 0 ((Get-B $vm 'et_flags' 0) -bor 8)      # type 0 shoots (ET_SHOOT) ...
    Set-B $vm 'et_speed' 0 0                                      # ... standing still
    Set-B $vm 'facing' 0 0

    # --- in front of the player, facing it
    Shooter $vm 100 1
    $f = Until-Shot $vm 6
    $s = if ((Get-B $vm 'sh_st' 3) -eq 1) { 3 } else { 2 }
    $ex = (Get-B $vm 'e_xl' 0) + 256 * (Get-B $vm 'e_xh' 0)
    $x1 = Shot-X $vm $s
    Check "facing the player, it shoots (after $f frames; slot $s, to the left, at x $x1, enemy at $ex)" ($f -gt 0 -and (Get-B $vm 'sh_dir' $s) -eq 1 -and $x1 -lt $ex -and $x1 -ge $ex - 8)
    Check ("at the middle of the enemy, the player's height (y {0}, player {1})" -f ((Get-B $vm 'sh_yl' $s) + 256 * (Get-B $vm 'sh_yh' $s)), (Get-W $vm 'py')) (
        (Get-B $vm 'sh_yl' $s) + 256 * (Get-B $vm 'sh_yh' $s) -eq (Get-W $vm 'py') + 4 + 6)
    Step $vm 0
    $x2 = Shot-X $vm $s
    Check "it flies at half the player's speed: 2 pixels a frame ($x1 -> $x2)" ($x1 - $x2 -eq 2)
    $hearts = Get-B $vm 'hearts'
    $hit = $false
    for ($i = 0; $i -lt 60 -and -not $hit; $i++) { Step $vm 0; $hit = (Get-B $vm 'hearts') -lt $hearts }
    Check "it hits the player: a heart ($hearts -> $(Get-B $vm 'hearts')), and it is spent" ($hit -and (Get-B $vm 'sh_st' $s) -eq 0 -and (Get-B $vm 'invul') -gt 0)
    Save-Shot $vm "$build\eshots.png"

    # --- the time between its shots: 40 steps, 80 frames
    Steps $vm 140                                                 # (the player stops blinking)
    Shooter $vm 120 1
    $f1 = Until-Shot $vm 6
    $gap = 0
    for ($i = 0; $i -lt 120; $i++) {                               # the first flies away ...
        $before = Enemy-Shots $vm
        Step $vm 0
        $gap++
        if ((Enemy-Shots $vm) -gt $before -or ((Enemy-Shots $vm) -eq 2)) { break }
        if ((Get-B $vm 'hearts') -lt $hearts - 1) { Set-B $vm 'hearts' 0 3 }
    }
    Check "the next shot after about 80 frames ($gap)" ($gap -ge 76 -and $gap -le 84)
    Put $vm $lbl['sh_st'] ([byte[]](0, 0, 0, 0))
    Set-B $vm 'hearts' 0 3

    # --- facing away: no shot
    Steps $vm 140
    Shooter $vm 100 0
    Check 'facing away from the player, it does not shoot' ((Until-Shot $vm 30) -lt 0)
    # --- behind the player, facing it: it shoots to the right
    Clear-Enemies $vm
    Set-W $vm 'px' 160
    Steps $vm 40
    Shooter $vm -100 0
    $f = Until-Shot $vm 6
    $s = if ((Get-B $vm 'sh_st' 3) -eq 1) { 3 } else { 2 }
    Check "left of the player, facing it: a shot to the right" ($f -gt 0 -and (Get-B $vm 'sh_dir' $s) -eq 0)
    Put $vm $lbl['sh_st'] ([byte[]](0, 0, 0, 0))
    Clear-Enemies $vm

    # --- the player high above (jumping): no shot
    Steps $vm 140
    $y0 = (Get-W $vm 'py') + 4
    Step $vm 1
    Steps $vm 14 1
    $up = (Get-W $vm 'py')
    Set-Enemy $vm 0 ((Get-W $vm 'px') + 100) $y0
    Set-B $vm 'eg_t' 0 0
    Set-B $vm 'e_dir' 0 1
    Check "the player in the air, well above its height (player y $up): no shot" ((Until-Shot $vm 4) -lt 0)
    Clear-Enemies $vm
    Steps $vm 60

    # --- jumping over a shot dodges it
    Steps $vm 60
    Shooter $vm 100 1
    $f = Until-Shot $vm 6
    $s = if ((Get-B $vm 'sh_st' 3) -eq 1) { 3 } else { 2 }
    $hearts = Get-B $vm 'hearts'
    for ($i = 0; $i -lt 60 -and (Shot-X $vm $s) -gt (Get-W $vm 'px') + 30; $i++) { Step $vm 0 }
    Step $vm 1
    Steps $vm 20 1
    Steps $vm 40
    Check "jumping over it: no heart lost ($hearts -> $(Get-B $vm 'hearts')), it flies on past" ((Get-B $vm 'hearts') -eq $hearts)
    Clear-Enemies $vm
    Put $vm $lbl['sh_st'] ([byte[]](0, 0, 0, 0))
    Steps $vm 30

    # --- coming onto the screen it waits a moment
    Shooter $vm 100 1 12
    $f = Until-Shot $vm 40
    Check "one that has just come onto the screen waits about 12 steps ($f frames)" ($f -ge 20 -and $f -le 28)
} finally { Stop-ViceMon $vm }

& "$root\build.ps1" | Out-Null
if ($LASTEXITCODE) { throw 'the build failed' }
if ($fail) { "FAILED: $fail"; exit 1 }
'ALL PASSED'
