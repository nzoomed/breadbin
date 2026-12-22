# blocks.ps1 - blocks the player bumps from below (src/blocks.inc), run in VICE
# frame by frame on the test level: a ? block put above the player turns into
# the used-block tile when the player jumps into it, gives a coin, and is still
# used after its column has been scrolled away and filled again.
#   .\tests\blocks.ps1
param([int]$Port = 6518)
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
# Frame by frame: VICE stays stopped at the start of a frame's game logic while
# the test reads and writes (Get-Mem -Hold, Put), and Step runs one frame on.
function Put($vm, [int]$addr, [byte[]]$bytes) {
    $end = $addr + $bytes.Length - 1
    $null = Send-Cmd $vm 0x02 ([byte[]](0, ($addr -band 255), ($addr -shr 8), ($end -band 255), ($end -shr 8), 0, 0, 0) + $bytes)
}
function Get-B($vm, [string]$name, [int]$i = 0) { (Get-Mem $vm ($lbl[$name] + $i) 1 -Hold)[0] }
function Get-W($vm, [string]$name) { $b = Get-Mem $vm $lbl[$name] 2 -Hold; $b[0] + 256 * $b[1] }
function Set-W($vm, [string]$name, [int]$v) { Put $vm $lbl[$name] ([byte[]](($v -band 255), ($v -shr 8))) }
function Step($vm, [int]$bits = 0) {
    if (-not (Stop-At $vm $lbl['game_logic'])) { throw 'the game did not reach its logic' }
    Put $vm $lbl['joy'] ([byte[]]((-bnot $bits) -band 255))
}
# the map strips: the character / colour at map cell (col, row)
function Cell-Addr($vm, [int]$base, [int]$col, [int]$row) {
    $base + (Get-B $vm 'maprow_lo' $row) + 256 * (Get-B $vm 'maprow_hi' $row) + ($col -band 63)
}
function Get-Cell($vm, [int]$col, [int]$row) { (Get-Mem $vm (Cell-Addr $vm 0x8000 $col $row) 1 -Hold)[0] }
function Put-Cell($vm, [int]$col, [int]$row, [int]$ch, [int]$co) {
    Put $vm (Cell-Addr $vm 0x8000 $col $row) ([byte[]]$ch)
    Put $vm (Cell-Addr $vm (256 * (Get-B $vm 'colmap_hi')) $col $row) ([byte[]]$co)
}

$vm = Start-ViceMon "-autostartprgmode 1 -autostart `"$build\engine.prg`"" $Port
try {
    Check 'the title shows' (Wait-Mem $vm $lbl['gstate'] 1 30)
    Check 'the level has blocks (bk_on)' ((Get-B $vm 'bk_on') -eq 1)
    $used = 0..7 | ForEach-Object { Get-B $vm 'bk_t' $_ }
    Check "the used-block tile read from the level: tile 10 ($($used -join ','))" (($used -join ',') -eq '4,4,4,4,14,14,14,14')
    Step $vm 16
    Step $vm 16
    Check 'fire starts the game' ((Get-B $vm 'gstate') -eq 0)
    Put $vm $lbl['e_state'] ([byte[]](,0 * 16))                  # no enemies in the way
    for ($i = 0; $i -lt 60; $i++) { Step $vm 0 }
    $px = Get-W $vm 'px'; $py = Get-W $vm 'py'
    Check "the player stands at the start ($px, $py)" ((Get-B $vm 'on_ground') -eq 1)

    # a ? block (character 5, as the test level's tile 5) 2 tiles above the head,
    # over the middle of the player
    $c = (($px + 6) -shr 3) -band 0xfffe
    $r = (($py -shr 3) - 5) -band 0xfffe
    foreach ($d in @(@(0, 0), @(1, 0), @(0, 1), @(1, 1))) { Put-Cell $vm ($c + $d[0]) ($r + $d[1]) 5 15 }
    $coins = Get-B $vm 'coins'; $score = Get-Mem $vm $lbl['score'] 3 -Hold
    $n0 = Get-B $vm 'taken_n'
    $hit = $false
    for ($i = 0; $i -lt 40 -and -not $hit; $i++) { Step $vm 1; $hit = (Get-Cell $vm $c $r) -ne 5 }
    $cells = @((Get-Cell $vm $c $r), (Get-Cell $vm ($c + 1) $r), (Get-Cell $vm $c ($r + 1)), (Get-Cell $vm ($c + 1) ($r + 1)))
    Check "a jump into it turns it into the used tile ($($cells -join ','))" ($hit -and ($cells -join ',') -eq '4,4,4,4')
    Check "it gives a coin ($coins -> $(Get-B $vm 'coins'))" ((Get-B $vm 'coins') -eq $coins + 1)
    $score2 = Get-Mem $vm $lbl['score'] 3 -Hold
    Check ("and its score ({0} -> {1})" -f (($score[2..0] | % { '{0:x2}' -f $_ }) -join ''), (($score2[2..0] | % { '{0:x2}' -f $_ }) -join '')) (
        ($score2[0] + 100 * $score2[1]) -ne ($score[0] + 100 * $score[1]))
    $n1 = Get-B $vm 'taken_n'
    $tr = if ($n1 -gt $n0) { (Get-Mem $vm (0xc300 + $n1 - 1) 1 -Hold)[0] } else { -1 }
    Check ("it is remembered as used (TAKEN_ROW {0:x2}: row {1} + `$40)" -f $tr, $r) ($n1 -eq $n0 + 1 -and $tr -eq ($r -bor 0x40))
    Check 'the head stopped: the player falls back' ((Get-W $vm 'pvy') -lt 0x8000)
    for ($i = 0; $i -lt 30; $i++) { Step $vm 1 }
    Check 'a used block gives nothing more' ((Get-B $vm 'coins') -eq $coins + 1 -and (Get-B $vm 'taken_n') -eq $n1)

    # scroll its column away (the player held high up, far to the right), then back
    $far = 120 * 8
    for ($i = 0; $i -lt 400; $i++) {
        Step $vm 0
        Set-W $vm 'px' ($(if ($i -lt 200) { $far } else { $px })); Set-W $vm 'py' 48; Set-W $vm 'pvy' 0
        if ($i -eq 199) { $away = Get-W $vm 'sm_rs' }
    }
    Check "its column left the strips (they start at column $away)" ($away -gt $c)
    $rs = Get-W $vm 'sm_rs'
    $cells = @((Get-Cell $vm $c $r), (Get-Cell $vm ($c + 1) $r), (Get-Cell $vm $c ($r + 1)), (Get-Cell $vm ($c + 1) ($r + 1)))
    Check "scrolled away and back (strips from column $rs): still used ($($cells -join ','))" ($rs -le $c -and ($cells -join ',') -eq '4,4,4,4')
    Resume-Vice $vm
} finally { Stop-ViceMon $vm }

if ($fail) { "$fail check(s) failed"; exit 1 }
'all block checks passed'
