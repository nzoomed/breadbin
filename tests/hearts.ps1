# hearts.ps1 - hearts and ammunition (src/hearts.inc), run in VICE frame by
# frame on the test level built with them (.\build.ps1 -Shoot -Health: 3
# hearts, 5 shots to start with, at most 12, 4 from a pickup): an enemy takes
# a heart and the player bounces and blinks; the last heart takes a life and
# the next life has them all again; each shot takes one, none are left; heart
# and ammunition pickups; the status bar. Builds the normal engine again at the
# end. A screenshot goes to build\hearts.png.
#   .\tests\hearts.ps1
param([int]$Port = 6521)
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
function Clear-Enemies($vm) { Put $vm $lbl['e_state'] ([byte[]](,0 * 16)) }
# enemy slot e: alive and on the screen, its top-left at (x, y)
function Set-Enemy($vm, [int]$e, [int]$x, [int]$y) {
    foreach ($t in @(@('e_type', 0), @('e_xl', ($x -band 255)), @('e_xh', ($x -shr 8)), @('e_yl', ($y -band 255)),
            @('e_yh', ($y -shr 8)), @('e_vx', 0), @('e_vy', 0), @('e_hits', 0), @('e_flash', 0),
            @('e_act', 1), @('e_state', 1))) { Set-B $vm $t[0] $e $t[1] }
}
# an enemy on the player for 3 frames (it touches once it has been drawn), then gone
function Hit($vm) {
    Set-Enemy $vm 0 ((Get-W $vm 'px')) ((Get-W $vm 'py') + 4)
    Steps $vm 3
    Clear-Enemies $vm
}
function Cell-Addr($vm, [int]$base, [int]$col, [int]$row) {
    $base + (Get-B $vm 'maprow_lo' $row) + 256 * (Get-B $vm 'maprow_hi' $row) + ($col -band 63)
}
# a 2 x 2 tile of characters ch (colour co) with its top-left cell at (col, row)
function Put-Tile($vm, [int]$col, [int]$row, [int[]]$ch, [int]$co) {
    $k = 0
    foreach ($d in @(@(0, 0), @(1, 0), @(0, 1), @(1, 1))) {
        Put $vm (Cell-Addr $vm 0x8000 ($col + $d[0]) ($row + $d[1])) ([byte[]]$ch[$k])
        Put $vm (Cell-Addr $vm (256 * (Get-B $vm 'colmap_hi')) ($col + $d[0]) ($row + $d[1])) ([byte[]]$co)
        $k++
    }
}
# a pickup where the player stands: the test level's diamond (characters 27-30)
# made into item `gives` (ATTR_COIN | GIVE_*), then taken
function Take($vm, [int]$gives) {
    Put $vm ($lbl['char_attr'] + 27) ([byte[]]($gives, $gives, $gives, $gives))
    $c = (((Get-W $vm 'px') + 6) -shr 3) -band 0xfffe
    $r = (((Get-W $vm 'py') + 4) -shr 3) -band 0xfffe
    Put-Tile $vm $c $r @(27, 28, 29, 30) 11
    Step $vm 0; Step $vm 0
}
# the status bar's glyph in slot k: its second row (the heart: $FF full, $99 empty)
function Hud-Row($vm, [int]$k, [int]$row = 1) {
    $a = (Get-B $vm 'slot_lo' $k) + 256 * (Get-B $vm 'slot_hi' $k) + $row * 3
    (Get-Mem $vm $a 1 -Hold)[0]
}
function Hud-Hearts($vm) { ((0..2) | ForEach-Object { '{0:x2}' -f (Hud-Row $vm $_) }) -join ' ' }
$GIVE_HEART = 0x84; $GIVE_AMMO = 0xa4                              # with ATTR_COIN

$vm = Start-ViceMon "-autostartprgmode 1 -autostart `"$build\engine.prg`"" $Port
try {
    Check 'the title shows' (Wait-Mem $vm $lbl['gstate'] 1 30)
    Check "the level's section: 3 hearts, 5 shots, at most 12, 4 from a pickup" ((Get-B $vm 'hl_on') -eq 1 -and
        (Get-B $vm 'hl_hearts') -eq 3 -and (Get-B $vm 'hl_ammo') -eq 5 -and (Get-B $vm 'hl_amax') -eq 0x12 -and (Get-B $vm 'hl_apick') -eq 4)
    $items = (32..47 | ForEach-Object { Get-B $vm 'bk_t' $_ }) -join ','
    Check "the heart's and the ammunition's item tiles (14, 16: $items)" ($items -eq '19,20,21,22,10,10,10,10,27,28,29,30,11,11,11,11')
    Step $vm 16
    Step $vm 16
    Check 'fire starts the game' ((Get-B $vm 'gstate') -eq 0)
    Clear-Enemies $vm
    Steps $vm 60
    Check "every heart and 5 shots ($(Get-B $vm 'hearts'), $('{0:x2}' -f (Get-B $vm 'ammo')))" ((Get-B $vm 'hearts') -eq 3 -and (Get-B $vm 'ammo') -eq 5)
    Check "the status bar: 3 hearts, a little man, a bullet ($(Hud-Hearts $vm))" ((Hud-Hearts $vm) -eq 'ff ff ff' -and (Hud-Row $vm 3 3) -eq 0x7e -and (Hud-Row $vm 6 3) -eq 0xff)
    $lives = Get-B $vm 'lives'

    # --- an enemy: a heart
    Hit $vm
    Check "an enemy takes a heart (hearts $(Get-B $vm 'hearts'), lives $(Get-B $vm 'lives'))" ((Get-B $vm 'hearts') -eq 2 -and (Get-B $vm 'lives') -eq $lives)
    Check "the player bounces up and blinks (invul $(Get-B $vm 'invul'))" ((Get-B $vm 'invul') -gt 90 -and (Get-B $vm 'pvy' 1) -ge 0x80)
    Step $vm 0
    Check "the status bar shows a heart lost ($(Hud-Hearts $vm))" ((Hud-Hearts $vm) -eq 'ff ff 99')
    Hit $vm
    Check 'while it blinks, another hit does nothing' ((Get-B $vm 'hearts') -eq 2)
    Save-Shot $vm "$build\hearts.png"
    Steps $vm 140
    Hit $vm
    Check "after it, the next takes another ($(Get-B $vm 'hearts'))" ((Get-B $vm 'hearts') -eq 1)

    # --- a cell that hurts (ATTR_HURT): as an enemy
    Steps $vm 140
    Set-B $vm 'hearts' 0 3
    Take $vm 0x10
    Check "a cell that hurts takes a heart (hearts $(Get-B $vm 'hearts'), blinking $(Get-B $vm 'invul'))" ((Get-B $vm 'hearts') -eq 2 -and (Get-B $vm 'invul') -gt 90)
    Steps $vm 60
    Check "while the player blinks it does nothing ($(Get-B $vm 'hearts'))" ((Get-B $vm 'hearts') -eq 2)
    Steps $vm 60
    Check "staying on it, the next one goes ($(Get-B $vm 'hearts'))" ((Get-B $vm 'hearts') -eq 1)
    Set-B $vm 'char_attr' 27 0; Set-B $vm 'char_attr' 28 0; Set-B $vm 'char_attr' 29 0; Set-B $vm 'char_attr' 30 0
    Check "no life lost ($(Get-B $vm 'lives'))" ((Get-B $vm 'lives') -eq $lives)

    # --- shots: each takes one
    Steps $vm 140
    $n = 0
    for ($k = 0; $k -lt 8; $k++) {
        Step $vm 0
        Step $vm 16                                               # (pressed: shot at this frame's logic)
        Step $vm 16
        if ((Get-Shots $vm) -gt 0) { $n++ }
        Steps $vm 45                                              # (gone after its range: 40 frames)
    }
    Check "of 8 presses, 5 shoot ($n), then none are left ($(Get-B $vm 'ammo'))" ($n -eq 5 -and (Get-B $vm 'ammo') -eq 0)

    # --- pickups
    Take $vm $GIVE_AMMO
    Check ("an ammunition pickup gives 4 shots ({0:x2})" -f (Get-B $vm 'ammo')) ((Get-B $vm 'ammo') -eq 4)
    Set-B $vm 'ammo' 0 0x10
    Steps $vm 4
    Take $vm $GIVE_AMMO
    Check ("at most 12: 10 + 4 = {0:x2}" -f (Get-B $vm 'ammo')) ((Get-B $vm 'ammo') -eq 0x12)
    Take $vm $GIVE_HEART
    Check "a heart pickup gives one back ($(Get-B $vm 'hearts'))" ((Get-B $vm 'hearts') -eq 2)
    Steps $vm 4
    Take $vm $GIVE_HEART
    Steps $vm 4
    Take $vm $GIVE_HEART
    Check "up to 3 ($(Get-B $vm 'hearts'))" ((Get-B $vm 'hearts') -eq 3)

    Set-B $vm 'hearts' 0 1
    Steps $vm 4
    Check "with every heart it stayed there, and is taken with one missing ($(Get-B $vm 'hearts'))" ((Get-B $vm 'hearts') -eq 2)

    # --- the last heart: a life
    Set-B $vm 'hearts' 0 1
    Set-B $vm 'ammo' 0 0x02
    Steps $vm 4
    Hit $vm
    Check "the last heart takes a life (lives $lives -> $(Get-B $vm 'lives'))" ((Get-B $vm 'lives') -eq $lives - 1)
    Check ("the next life has every heart and 5 shots ({0}, {1:x2})" -f (Get-B $vm 'hearts'), (Get-B $vm 'ammo')) ((Get-B $vm 'hearts') -eq 3 -and (Get-B $vm 'ammo') -eq 5)
} finally { Stop-ViceMon $vm }

& "$root\build.ps1" | Out-Null
if ($LASTEXITCODE) { throw 'the build failed' }
if ($fail) { "FAILED: $fail"; exit 1 }
'ALL PASSED'
