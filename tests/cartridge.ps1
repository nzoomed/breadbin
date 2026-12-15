# cartridge.ps1 - a game on an EasyFlash cartridge, run in VICE: it starts at
# power-on, and its levels come from the cartridge: level 1 finished, LEVEL 02
# copied in and started; game over, LEVEL 01 copied in again for the title.
# Each must be in memory byte for byte as the disk holds it.
# Run tests\editor_roundtrip.ps1 first: it makes build\editor-test.crt (the
# edited test game, two levels) and build\editor-test.d64 (the same on a disk).
param([int]$Port = 6513)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$build = Join-Path $root 'build'
. (Join-Path $PSScriptRoot 'vicemon.ps1')

$crt = Join-Path $build 'editor-test.crt'
if (-not (Test-Path $crt)) { 'Run tests\editor_roundtrip.ps1 first: it makes build\editor-test.crt'; exit 1 }
$lbl = @{}
foreach ($l in Get-Content (Join-Path $build 'engine.lbl')) {
    $q = $l.Split(' '); if ($q.Count -ge 3) { $lbl[$q[2].TrimStart('.')] = [Convert]::ToInt32($q[1], 16) }
}
$fail = 0
function Check([string]$what, [bool]$ok) {
    if ($ok) { "  ok    $what" } else { "  FAIL  $what"; $script:fail++ }
}

# the level files, as the disk holds them
$c1541 = (Get-ChildItem (Join-Path $root 'tools\vice') -Recurse -Filter c1541.exe | Select-Object -First 1).FullName
$tmp = Join-Path $build 'cart'
$null = New-Item -ItemType Directory -Force $tmp
Remove-Item "$tmp\l*.prg" -ErrorAction SilentlyContinue
& $c1541 -attach (Join-Path $build 'editor-test.d64') -read 'level 01' "$tmp\l1.prg" -read 'level 02' "$tmp\l2.prg" | Out-Null
$files = @{ 1 = [IO.File]::ReadAllBytes("$tmp\l1.prg"); 2 = [IO.File]::ReadAllBytes("$tmp\l2.prg") }
function Test-Level($vm, [int]$n) {
    # (up to $4000: a packed map may run on past it, and is copied away at the
    # level's start, before the memory from $4000 on is used for the screens)
    $f = $files[$n]
    $len = [Math]::Min($f.Length - 2, 0x4000 - $lbl['level_data'])
    $got = Get-Mem $vm $lbl['level_data'] $len
    $got[44] = $got[44] -band 0x7f                                # (LFF_MOVED: set once the map is copied away)
    return [Convert]::ToBase64String($got) -eq [Convert]::ToBase64String([byte[]]$f[2..($len + 1)])
}
# The packed map, characters and sprites, the end of the level file, copied after the map strips (mapdata)
function Test-Map($vm, [int]$n) {
    $f = $files[$n]
    $at = 2 + $f[28] + 256 * $f[29]; $len = $f.Length - $at
    $m = Get-Mem $vm $lbl['mapdata'] 2
    $got = Get-Mem $vm ($m[0] + 256 * $m[1]) $len
    return [Convert]::ToBase64String($got) -eq [Convert]::ToBase64String($f, $at, $len)
}

$GOAL_X = 77; $GOAL_Y = 18; $LEVEL_NUM = 42                       # the test level's flag
$vm = Start-ViceMon "-cartcrt `"$crt`"" $Port
try {
    Check 'the title shows' (Wait-Mem $vm $lbl['gstate'] 1 30)
    Check 'the game knows it is on a cartridge (drive $FF)' ((Get-Mem $vm 0x7e00 1)[0] -eq 0xff)
    Check 'the title plays its song' ((Get-Mem $vm $lbl['m_on'] 1)[0] -eq 1)
    Save-Shot $vm "$build\cart-title.png"

    # the player starts on the flag: fire, and level 1 is complete at once
    $x = $GOAL_X * 16; $y = ($GOAL_Y + 1) * 16 - 21
    Set-Mem $vm $lbl['lv_start_x'] ([byte[]](($x -band 255), ($x -shr 8)))
    Set-Mem $vm $lbl['lv_start_y'] ([byte[]](($y -band 255), ($y -shr 8)))
    Send-Input $vm $lbl['game_logic'] $lbl['joy'] 0x10
    Check 'level 1 complete' (Wait-Mem $vm $lbl['gstate'] 2 5)
    $ok = $false
    for ($t = 0; $t -lt 50 -and -not $ok; $t++) {
        Start-Sleep -Milliseconds 200
        $g = Get-Mem $vm 0x7e00 4                                 # g_dev, g_state, g_level, g_loaded
        $ok = $g[2] -eq 2 -and $g[3] -eq 2 -and (Get-Mem $vm $lbl['gstate'] 1)[0] -eq 0
    }
    Check 'LEVEL 02 copied from the cartridge and started' $ok
    Check 'level 2 in memory, byte for byte' (Test-Level $vm 2)
    # (the level is set up once its song starts: lives and all)
    Check 'the level plays its song' (Wait-Mem $vm $lbl['m_on'] 1 10)
    Check 'and its map is in place' (Test-Map $vm 2)
    Start-Sleep -Milliseconds 500
    Save-Shot $vm "$build\cart-level2.png"

    Set-Mem $vm $lbl['lives'] ([byte[]](1))
    Set-Mem $vm $lbl['py'] ([byte[]](0, 0x0f))                    # far below the map: falls out
    Check 'the last life lost: GAME OVER' (Wait-Mem $vm $lbl['gstate'] 3 5)
    Check 'then the title, with LEVEL 01 copied in again' (Wait-Mem $vm $lbl['gstate'] 1 10)
    Check 'level 1 in memory, byte for byte' (Test-Level $vm 1)
    Check 'and its map is in place' (Test-Map $vm 1)
    Check 'the title plays its song again' ((Get-Mem $vm $lbl['m_on'] 1)[0] -eq 1)
} finally { Stop-ViceMon $vm }

if ($fail) { "$fail check(s) failed"; exit 1 }
'all cartridge checks passed'
