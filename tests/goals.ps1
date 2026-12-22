# goals.ps1 - checkpoints and locked goals (src/goals.inc), run in VICE frame
# by frame on the test level, its flag (characters 15-18) made into each in
# turn: a locked goal doesn't finish the level while enemies that start within
# 20 tiles of it are not beaten, and does once they are; a checkpoint becomes
# where the player starts again, and a life lost starts there; one left of
# the start now changes nothing.
#   .\tests\goals.ps1
param([int]$Port = 6523)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$build = Join-Path $root 'build'
. (Join-Path $PSScriptRoot 'vicemon.ps1')

& "$root\build.ps1" | Out-Null
if ($LASTEXITCODE) { throw 'the build failed' }
if ($LASTEXITCODE) { 'the build failed'; exit 1 }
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
$GOAL_X = 77; $GOAL_Y = 18                                        # the test level's flag
$FX = $GOAL_X * 16; $FY = ($GOAL_Y + 1) * 16 - 20                 # the player standing on it (PL_H 20)
# the flag's four characters: behaviour a
function Set-Flag($vm, [int]$a) { Put $vm ($lbl['char_attr'] + 15) ([byte[]]($a, $a, $a, $a)) }
# the player put at (x, y), still
function Put-Player($vm, [int]$x, [int]$y) {
    Set-W $vm 'px' $x; Set-W $vm 'py' $y; Set-W $vm 'pvx' 0; Set-W $vm 'pvy' 0
}
# the player on the flag, the camera with it (the map around the camera is filled in)
function Go-Flag($vm) {
    Put-Player $vm $FX $FY
    Set-B $vm 'cam_reset' 0 1
    for ($i = 0; $i -lt 20; $i++) { Put-Player $vm $FX ($FY - 40); Put $vm $lbl['e_state'] ([byte[]](,0 * 16)); Step $vm 0 }
}
function Ob-X($vm, [int]$i) { (Get-B $vm 'ob_xl' $i) + 256 * (Get-B $vm 'ob_xh' $i) }
# the level's enemies starting within 20 tiles of the flag
function Near($vm) { @(0..((Get-B $vm 'ob_n') - 1) | Where-Object { [Math]::Abs((Ob-X $vm $_) - $FX) -lt 320 }) }
# from the title: start the game, no enemies on the screen
function Start-Play($vm) {
    Step $vm 16
    Step $vm 16
    Put $vm $lbl['e_state'] ([byte[]](,0 * 16))
    Steps $vm 10
}

# Whether every pixel of the status bar's sprites (SPR_HUD, 21 glyphs of 8x8) is
# what the lives, coins and score make it (draw_glyph draws only what changes)
function Test-Bar($vm) {
    $d = { param($v) ($v -shr 4), ($v -band 15) }                   # BCD: two digits
    $want = @(10, ((Get-B $vm 'lives') -band 15), 12, 12, 11) + (& $d (Get-B $vm 'coins')) + (,12 * 8)     # 10 heart, 11 coin, 12 space
    foreach ($i in 2, 1, 0) { $want += & $d (Get-B $vm 'score' $i) }
    $font = Get-Mem $vm $lbl['font'] 104 -Hold
    $bar = Get-Mem $vm 0x5200 448 -Hold
    for ($k = 0; $k -lt 21; $k++) {
        for ($r = 0; $r -lt 8; $r++) {
            if ($bar[[math]::Floor($k / 3) * 64 + $k % 3 + $r * 3] -ne $font[$want[$k] * 8 + $r]) { return $false }
        }
    }
    return $true
}

$vm = Start-ViceMon "-autostartprgmode 1 -autostart `"$build\engine.prg`"" $Port
try {
    Check 'the title shows' (Wait-Mem $vm $lbl['gstate'] 1 30)

    # --- a locked goal (ATTR_GOAL | GOAL_LOCKED)
    Set-Flag $vm 0x48
    Start-Play $vm
    $near = Near $vm
    Check 'the status bar shows the lives, coins and score' (Test-Bar $vm)
    Go-Flag $vm
    Check "enemies start within 20 tiles of the flag: $($near.Count)" ($near.Count -gt 0)
    $over = $false
    for ($i = 0; $i -lt 40; $i++) {
        Put-Player $vm $FX $FY
        Put $vm $lbl['e_state'] ([byte[]](,0 * 16))
        Step $vm 0
        if ((Get-B $vm 'gstate') -ne 0) { $over = $true }
    }
    Check "on the locked flag, with them not beaten: the level goes on (state $(Get-B $vm 'gstate'))" (-not $over)
    foreach ($k in $near | Select-Object -Skip 1) { Set-B $vm 'ob_st' $k 2 }
    Put-Player $vm $FX $FY
    Steps $vm 10
    Check "all but one beaten: still locked (state $(Get-B $vm 'gstate'))" ((Get-B $vm 'gstate') -eq 0)
    for ($i = 0; $i -lt 60; $i++) { Put-Player $vm $FX $FY; Put $vm $lbl['e_state'] ([byte[]](,0 * 16)); Step $vm 0 }
    Check "the status bar says how many are left ($(Get-B $vm 'gl_n'))" ((Get-B $vm 'gl_n') -eq 1 -and (Get-B $vm 'gl_msg') -gt 0 -and (Get-B $vm 'hud_cols' 0) -eq 7 -and (Get-B $vm 'hud_x' 3) -eq (Get-B $vm 'hud_x' 2) + 24)
    Save-Shot $vm "$build\goals-locked.png"
    for ($i = 0; $i -lt 70; $i++) { Put-Player $vm $FX ($FY - 60); Put $vm $lbl['e_state'] ([byte[]](,0 * 16)); Step $vm 0 }
    Check "and away from the flag shows the lives and score again (colour $(Get-B $vm 'hud_cols' 0))" ((Get-B $vm 'gl_msg') -eq 0 -and (Get-B $vm 'hud_cols' 0) -eq 10 -and (Get-B $vm 'hud_dirty') -eq 0)
    Check "every pixel of them right, with the coin picked up on the way ($(Get-B $vm 'coins'))" ((Get-B $vm 'coins') -eq 1 -and (Test-Bar $vm))
    Set-B $vm 'ob_st' $near[0] 2
    $done = $false
    for ($i = 0; $i -lt 10 -and -not $done; $i++) { Put-Player $vm $FX $FY; Step $vm 0; $done = (Get-B $vm 'gstate') -eq 4 }
    Check "every one beaten: the flag finishes the level (THE END, state $(Get-B $vm 'gstate'))" $done
    Save-Shot $vm "$build\goals.png"

    # --- a checkpoint (ATTR_GOAL | GOAL_CHECK)
    Check 'then the title again' (Wait-Mem $vm $lbl['gstate'] 1 15)
    Set-Flag $vm 0x28
    Start-Play $vm
    Check 'a new game: no coins, and the status bar shows it' ((Get-B $vm 'coins') -eq 0 -and (Test-Bar $vm))
    $sx = Get-W $vm 'lv_start_x'; $sy = Get-W $vm 'lv_start_y'
    Go-Flag $vm
    Check "jumping over the checkpoint counts ($(Get-W $vm 'lv_start_x'), $(Get-W $vm 'lv_start_y'))" ((Get-W $vm 'lv_start_x') -eq $FX -and (Get-W $vm 'lv_start_y') -eq $FY)
    Check "and the status bar says so (message $(Get-B $vm 'gl_msg'), colour $(Get-B $vm 'hud_cols' 0))" ((Get-B $vm 'gl_msg') -gt 0 -and (Get-B $vm 'hud_cols' 0) -eq 7)
    Set-W $vm 'lv_start_x' $sx; Set-W $vm 'lv_start_y' $sy          # (the start as it was: now touched)
    for ($i = 0; $i -lt 4; $i++) { Put-Player $vm ($FX - 40) $FY; Step $vm 0 }
    Check "beside it: no change ($(Get-W $vm 'lv_start_x'))" ((Get-W $vm 'lv_start_x') -eq $sx)
    Set-B $vm 'ob_st' 0 2                                          # (one beaten before the checkpoint)
    for ($i = 0; $i -lt 4; $i++) { Put-Player $vm $FX $FY; Step $vm 0 }
    Set-B $vm 'ob_st' 1 2                                          # (and one after it)
    Check "the checkpoint is where the player starts now ($sx, $sy -> $(Get-W $vm 'lv_start_x'), $(Get-W $vm 'lv_start_y'))" (
        (Get-W $vm 'lv_start_x') -eq $FX -and (Get-W $vm 'lv_start_y') -eq $FY)
    Check 'and the level goes on' ((Get-B $vm 'gstate') -eq 0)
    $lives = Get-B $vm 'lives'
    Put-Player $vm ($FX - 100) 900                                 # (fallen out of the map)
    Steps $vm 4
    Check "a life lost ($lives -> $(Get-B $vm 'lives')): the player starts again on the checkpoint ($(Get-W $vm 'px'), $(Get-W $vm 'py'))" (
        (Get-B $vm 'lives') -eq $lives - 1 -and (Get-W $vm 'px') -eq $FX -and (Get-W $vm 'py') -eq $FY)
    Check "the enemy beaten before the checkpoint stays gone ($(Get-B $vm 'ob_st' 0)), the one beaten after it is back ($(Get-B $vm 'ob_st' 1))" (
        (Get-B $vm 'ob_st' 0) -ge 2 -and (Get-B $vm 'ob_st' 1) -lt 2)
    Set-W $vm 'lv_start_x' ($FX + 160)
    for ($i = 0; $i -lt 4; $i++) { Put-Player $vm $FX $FY; Step $vm 0 }
    Check "a checkpoint left of the start now changes nothing ($(Get-W $vm 'lv_start_x'))" ((Get-W $vm 'lv_start_x') -eq $FX + 160)
} finally { Stop-ViceMon $vm }

if ($fail) { "FAILED: $fail"; exit 1 }
'ALL PASSED'
