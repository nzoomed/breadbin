# pickups.ps1 - items from blocks and pickups on the map (src/blocks.inc), run
# in VICE frame by frame on the test level: a block that gives an item shows
# it on top, the item is taken by standing on it (extra life, power-up, bonus),
# the taken list keeps both, a life is lost with the power-up, a block in the
# top rows gives its item at once, and lives stop at 9.
#   .\tests\pickups.ps1
param([int]$Port = 6519)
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
function Set-B($vm, [string]$name, [int]$v) { Put $vm $lbl[$name] ([byte[]]$v) }
function Get-W($vm, [string]$name) { $b = Get-Mem $vm $lbl[$name] 2 -Hold; $b[0] + 256 * $b[1] }
function Set-W($vm, [string]$name, [int]$v) { Put $vm $lbl[$name] ([byte[]](($v -band 255), (($v -shr 8) -band 255))) }
function Step($vm, [int]$bits = 0) {
    if (-not (Stop-At $vm $lbl['game_logic'])) { throw 'the game did not reach its logic' }
    Put $vm $lbl['joy'] ([byte[]]((-bnot $bits) -band 255))
}
function Cell-Addr($vm, [int]$base, [int]$col, [int]$row) {
    $base + (Get-B $vm 'maprow_lo' $row) + 256 * (Get-B $vm 'maprow_hi' $row) + ($col -band 63)
}
function Get-Cell($vm, [int]$col, [int]$row) { (Get-Mem $vm (Cell-Addr $vm 0x8000 $col $row) 1 -Hold)[0] }
function Get-Tile($vm, [int]$col, [int]$row) {
    @((Get-Cell $vm $col $row), (Get-Cell $vm ($col + 1) $row), (Get-Cell $vm $col ($row + 1)), (Get-Cell $vm ($col + 1) ($row + 1))) -join ','
}
# a 2 x 2 tile of character ch (colour co) with its top-left cell at (col, row)
function Put-Tile($vm, [int]$col, [int]$row, [int[]]$ch, [int]$co) {
    $k = 0
    foreach ($d in @(@(0, 0), @(1, 0), @(0, 1), @(1, 1))) {
        Put $vm (Cell-Addr $vm 0x8000 ($col + $d[0]) ($row + $d[1])) ([byte[]]$ch[$k])
        Put $vm (Cell-Addr $vm (256 * (Get-B $vm 'colmap_hi')) ($col + $d[0]) ($row + $d[1])) ([byte[]]$co)
        $k = [Math]::Min($k + 1, $ch.Count - 1)
    }
}
function Score($vm) { $s = Get-Mem $vm $lbl['score'] 3 -Hold; (($s[2..0] | % { '{0:x2}' -f $_ }) -join '') }
function Last-Taken($vm, [int]$back = 1) { $n = Get-B $vm 'taken_n'; (Get-Mem $vm (0xc300 + $n - $back) 1 -Hold)[0] }

# the player back at (x, y), standing still, then landed
function Stand($vm, [int]$x, [int]$y) {
    Set-W $vm 'px' $x; Set-W $vm 'py' $y; Set-W $vm 'pvy' 0; Set-W $vm 'pvx' 0
    for ($i = 0; $i -lt 30; $i++) { Step $vm 0 }
}
# a block of character ch 2 tiles above the player's head; jump into it.
# Returns its top-left cell.
function Bump($vm, [int]$ch) {
    $px = Get-W $vm 'px'; $py = Get-W $vm 'py'
    $c = (($px + 6) -shr 3) -band 0xfffe
    $r = (($py -shr 3) - 5) -band 0xfffe
    Put-Tile $vm $c $r @($ch) 15
    $hit = $false
    for ($i = 0; $i -lt 40 -and -not $hit; $i++) { Step $vm 1; $hit = (Get-Cell $vm $c $r) -ne $ch }
    @($c, $r)
}

$vm = Start-ViceMon "-autostartprgmode 1 -autostart `"$build\engine.prg`"" $Port
try {
    Check 'the title shows' (Wait-Mem $vm $lbl['gstate'] 1 30)
    $items = (8..31 | ForEach-Object { Get-B $vm 'bk_t' $_ }) -join ','
    Check "the item tiles read from the level: 14, 15, 16 ($items)" ($items -eq '19,20,21,22,10,10,10,10,23,24,25,26,15,15,15,15,27,28,29,30,11,11,11,11')
    Step $vm 16
    Step $vm 16
    Check 'fire starts the game' ((Get-B $vm 'gstate') -eq 0)
    Put $vm $lbl['e_state'] ([byte[]](,0 * 16))                  # no enemies in the way
    for ($i = 0; $i -lt 60; $i++) { Step $vm 0 }
    $x0 = Get-W $vm 'px'; $y0 = Get-W $vm 'py'
    Check "the player stands at the start ($x0, $y0)" ((Get-B $vm 'on_ground') -eq 1)

    # --- a block that gives a life: the heart appears on top
    $lives = Get-B $vm 'lives'; $n0 = Get-B $vm 'taken_n'
    $c, $r = Bump $vm 31
    Check "the life block turns into the used tile ($(Get-Tile $vm $c $r))" ((Get-Tile $vm $c $r) -eq '4,4,4,4')
    Check "the heart stands on top ($(Get-Tile $vm $c ($r - 2)))" ((Get-Tile $vm $c ($r - 2)) -eq '19,20,21,22')
    Check 'no life yet' ((Get-B $vm 'lives') -eq $lives)
    Check ("remembered with its item (TAKEN_ROW {0:x2}: row {1} + `$80)" -f (Last-Taken $vm), $r) (
        (Get-B $vm 'taken_n') -eq $n0 + 1 -and (Last-Taken $vm) -eq ($r -bor 0x80))
    for ($i = 0; $i -lt 30; $i++) { Step $vm 0 }
    Check 'the heart stays where it is' ((Get-Tile $vm $c ($r - 2)) -eq '19,20,21,22')

    # standing on the block takes it
    Stand $vm ($c * 8 + 2) ($r * 8 - 20)
    Check "standing on the block takes the heart: lives $lives -> $(Get-B $vm 'lives')" ((Get-B $vm 'lives') -eq $lives + 1)
    Check "its cells are sky ($(Get-Tile $vm $c ($r - 2)))" ((Get-Tile $vm $c ($r - 2)) -eq '0,0,0,0')
    Check ("the block's entry lost its item ({0:x2})" -f (Last-Taken $vm)) (
        (Get-B $vm 'taken_n') -eq $n0 + 1 -and (Last-Taken $vm) -eq ($r -bor 0x40))

    # --- the power-up, from a block one tile further left
    Stand $vm ($x0 - 32) $y0
    $c2, $r2 = Bump $vm 32
    Check "the power block shows the star ($(Get-Tile $vm $c2 ($r2 - 2)))" ((Get-Tile $vm $c2 ($r2 - 2)) -eq '23,24,25,26')
    Check 'no power-up before it is taken' ((Get-B $vm 'pw_on') -eq 0)
    Stand $vm ($c2 * 8 + 2) ($r2 * 8 - 20)
    Check 'standing on it takes the power-up' ((Get-B $vm 'pw_on') -eq 1)
    $col = -1
    for ($k = 0; $k -lt 20; $k++) { if ((Get-B $vm 'v_ptr' $k) -ge 0x40 -and (Get-B $vm 'v_ptr' $k) -lt 0x48) { $col = Get-B $vm 'v_col' $k } }
    Check "the player takes the star's colour: yellow ($col)" ($col -eq 7)
    Check 'the status bar says RAPID FIRE' ((Get-B $vm 'gl_msg') -gt 0 -and (Get-W $vm 'msg_ptr') -eq $lbl['msg_rapid'] -and (Get-B $vm 'hud_cols') -eq 7)

    # a life lost: the power-up goes with it
    $lives = Get-B $vm 'lives'
    Set-W $vm 'py' ((Get-W $vm 'py_out') + 8)
    for ($i = 0; $i -lt 5; $i++) { Step $vm 0 }
    Check "a life lost ($lives -> $(Get-B $vm 'lives')) takes the power-up with it" ((Get-B $vm 'lives') -eq $lives - 1 -and (Get-B $vm 'pw_on') -eq 0)
    for ($i = 0; $i -lt 60; $i++) { Step $vm 0 }

    # --- the bonus, a pickup on the map: a diamond where the player stands
    Stand $vm $x0 $y0
    $s0 = Score $vm; $n0 = Get-B $vm 'taken_n'
    $c3 = (($x0 + 6) -shr 3) -band 0xfffe
    $r3 = (($y0 + 4) -shr 3) -band 0xfffe
    Put-Tile $vm $c3 $r3 @(27, 28, 29, 30) 11
    Step $vm 0; Step $vm 0
    $s1 = Score $vm
    Check "a diamond on the map gives 1000 points ($s0 -> $s1)" ([int]$s1 -eq [int]$s0 + 1000)
    Check ("and is remembered as a taken coin ({0:x2})" -f (Last-Taken $vm)) ((Get-B $vm 'taken_n') -eq $n0 + 1 -and (Last-Taken $vm) -eq $r3)

    # --- lives stop at 9
    Set-B $vm 'lives' 9
    Put-Tile $vm $c3 $r3 @(19, 20, 21, 22) 10
    Step $vm 0; Step $vm 0
    Check "a heart with 9 lives: still $(Get-B $vm 'lives')" ((Get-B $vm 'lives') -eq 9 -and (Get-Tile $vm $c3 $r3) -eq '0,0,0,0')

    # --- a block in the top two rows has no room on top: its item at once
    $s0 = Score $vm; $n0 = Get-B $vm 'taken_n'
    Put-Tile $vm $c3 0 @(33) 15
    Set-W $vm 'py' 18; Set-W $vm 'pvy' 0xfd00
    for ($i = 0; $i -lt 3; $i++) { Step $vm 0 }
    $s1 = Score $vm
    Check "a bonus block in row 0 gives 1000 points at once ($s0 -> $s1)" ([int]$s1 -eq [int]$s0 + 1000 -and (Get-Tile $vm $c3 0) -eq '4,4,4,4')
    Check ("remembered as used, no item (TAKEN_ROW {0:x2})" -f (Last-Taken $vm)) ((Get-B $vm 'taken_n') -eq $n0 + 1 -and (Last-Taken $vm) -eq 0x40)
    for ($i = 0; $i -lt 60; $i++) { Step $vm 0 }

    # --- a block whose item is left standing: the map's own bonus block (tile
    # 34, 10: cells 68, 20; which item it gives comes from the map when its
    # column is filled again)
    $c4 = 68; $r4 = 20
    for ($i = 0; $i -lt 90; $i++) { Step $vm 0; Set-W $vm 'px' ($c4 * 8); Set-W $vm 'py' 120; Set-W $vm 'pvy' 0 }
    Check "the map's bonus block ($(Get-Tile $vm $c4 $r4))" ((Get-Tile $vm $c4 $r4) -eq '33,33,33,33')
    Set-W $vm 'py' (($r4 + 2) * 8 + 2); Set-W $vm 'pvy' 0xfd00
    for ($i = 0; $i -lt 10 -and (Get-Cell $vm $c4 $r4) -eq 33; $i++) { Step $vm 0 }
    Check "the bonus block shows the diamond ($(Get-Tile $vm $c4 ($r4 - 2)))" ((Get-Tile $vm $c4 ($r4 - 2)) -eq '27,28,29,30')

    # --- scroll the columns away and back: the blocks used, the heart and star
    # taken, the diamond still standing
    $far = 150 * 8
    $bonus = $null
    for ($i = 0; $i -lt 600; $i++) {
        Step $vm 0
        Set-W $vm 'px' ($(if ($i -lt 300) { $far } else { $x0 })); Set-W $vm 'py' 48; Set-W $vm 'pvy' 0
        if ($i -eq 299) { $away = Get-W $vm 'sm_rs' }
        if ($i -gt 300 -and -not $bonus) { $rs = Get-W $vm 'sm_rs'; if ($rs -le 40) { $bonus = @((Get-Tile $vm $c4 $r4), (Get-Tile $vm $c4 ($r4 - 2))) } }
    }
    Check "the columns left the strips (they start at column $away)" ($away -gt $c4)
    Check "scrolled back: the life block used, the heart gone ($(Get-Tile $vm $c $r) / $(Get-Tile $vm $c ($r - 2)))" (
        (Get-Tile $vm $c $r) -eq '4,4,4,4' -and (Get-Tile $vm $c ($r - 2)) -eq '0,0,0,0')
    Check "and the power block too ($(Get-Tile $vm $c2 $r2) / $(Get-Tile $vm $c2 ($r2 - 2)))" (
        (Get-Tile $vm $c2 $r2) -eq '4,4,4,4' -and (Get-Tile $vm $c2 ($r2 - 2)) -eq '0,0,0,0')
    Check "the bonus block used, its diamond still on top ($($bonus -join ' / '), on the way back)" (
        ($bonus -join '/') -eq '4,4,4,4/27,28,29,30')
    Check "the diamond still gone ($(Get-Tile $vm $c3 $r3)), the top-row block still used ($(Get-Tile $vm $c3 0))" (
        (Get-Tile $vm $c3 $r3) -eq '0,0,0,0' -and (Get-Tile $vm $c3 0) -eq '4,4,4,4')
    Resume-Vice $vm
} finally { Stop-ViceMon $vm }

# NTSC: a block's heart appears and is taken the same way
$vm = Start-ViceMon "-ntsc -autostartprgmode 1 -autostart `"$build\engine.prg`"" $Port
try {
    Check 'NTSC: the title shows' (Wait-Mem $vm $lbl['gstate'] 1 30)
    Check ('NTSC: the machine is told apart (ntsc {0})' -f (Get-B $vm 'ntsc')) ((Get-B $vm 'ntsc') -ne 0)
    Step $vm 16
    Step $vm 16
    Put $vm $lbl['e_state'] ([byte[]](,0 * 16))
    for ($i = 0; $i -lt 60; $i++) { Step $vm 0 }
    $lives = Get-B $vm 'lives'
    $c, $r = Bump $vm 31
    Check "NTSC: the life block shows the heart ($(Get-Tile $vm $c $r) / $(Get-Tile $vm $c ($r - 2)))" (
        (Get-Tile $vm $c $r) -eq '4,4,4,4' -and (Get-Tile $vm $c ($r - 2)) -eq '19,20,21,22')
    Stand $vm ($c * 8 + 2) ($r * 8 - 20)
    Check "NTSC: standing on the block takes it: lives $lives -> $(Get-B $vm 'lives')" ((Get-B $vm 'lives') -eq $lives + 1)
    Resume-Vice $vm
} finally { Stop-ViceMon $vm }

# A game made in the editor (tests\editor_roundtrip.ps1 writes it): a new block
# giving the power-up above the start, shooting only after the power-up. It
# starts playing at once.
function Get-Shots($vm) { (Get-B $vm 'sh_st' 0) + (Get-B $vm 'sh_st' 1) + (Get-B $vm 'sh_st' 2) }
$made = Join-Path $build 'editor-blocks.bin'
if (-not (Test-Path $made)) {
    "  FAIL  no $made (run tests\editor_roundtrip.ps1 first)"; $fail++
} else {
    & "$root\build.ps1" -LevelBin $made | Out-Null
    if ($LASTEXITCODE) { throw 'the build failed' }
    if ($LASTEXITCODE) { 'the build with the editor''s game failed'; exit 1 }
    $vm = Start-ViceMon "-autostartprgmode 1 -autostart `"$build\engine.prg`"" $Port
    try {
        Check 'editor game: set up, playing at once' ((Wait-Mem $vm $lbl['sh_on'] 1 30) -and (Get-B $vm 'gstate') -eq 0)
        $used = (0..7 | ForEach-Object { Get-B $vm 'bk_t' $_ }) -join ','
        Check "editor game: blocks on, shooting only after the power-up, the used tile ($used)" (
            (Get-B $vm 'bk_on') -eq 1 -and (Get-B $vm 'bk_flags') -eq 1 -and $used -eq '4,4,4,4,14,14,14,14')
        for ($i = 0; $i -lt 60; $i++) { Step $vm 0 }
        Step $vm 16
        Step $vm 16
        for ($i = 0; $i -lt 3; $i++) { Step $vm 0 }
        Check 'editor game: fire does nothing before the power-up' ((Get-Shots $vm) -eq 0)
        $c = 2; $r = 32                                               # its block: tile 1, 16
        $star = (16..19 | ForEach-Object { Get-B $vm 'bk_t' $_ }) -join ','
        $hit = $false
        for ($i = 0; $i -lt 40 -and -not $hit; $i++) { Step $vm 1; $hit = (Get-Cell $vm $c $r) -eq 4 }
        Check "editor game: a jump bumps its block, the star on top ($(Get-Tile $vm $c $r) / $(Get-Tile $vm $c ($r - 2)))" (
            $hit -and (Get-Tile $vm $c ($r - 2)) -eq $star)
        for ($i = 0; $i -lt 40; $i++) { Step $vm 0 }
        Stand $vm ($c * 8 + 2) ($r * 8 - 20)
        Check 'editor game: standing on the block takes the power-up' ((Get-B $vm 'pw_on') -eq 1)
        Stand $vm 16 ($r * 8 + 44)
        Step $vm 16
        Step $vm 0
        Check 'editor game: now fire shoots' ((Get-Shots $vm) -eq 1)
        Resume-Vice $vm
    } finally { Stop-ViceMon $vm }
    & "$root\build.ps1" | Out-Null
    if ($LASTEXITCODE) { throw 'the build failed' }
}

if ($fail) { "$fail check(s) failed"; exit 1 }
'all pickup checks passed'
