# gameflow.ps1 - the game around the levels, run in VICE: the title, fire to
# start, the goal, game over, and a game of two levels loaded from a disk.
# Run build.ps1 first. Screenshots go to build\flow-*.png.
# -TrueDrive loads the levels through an emulated 1541 (slow) instead of VICE's
# fast virtual drive (which fails a load now and then: the engine tries 3 times).
param([int]$Port = 6503, [switch]$TrueDrive)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$build = Join-Path $root 'build'
. (Join-Path $PSScriptRoot 'vicemon.ps1')

$lbl = @{}
foreach ($l in Get-Content (Join-Path $build 'engine.lbl')) {
    $q = $l.Split(' '); if ($q.Count -ge 3) { $lbl[$q[2].TrimStart('.')] = [Convert]::ToInt32($q[1], 16) }
}
$fail = 0
function Check([string]$what, [bool]$ok) {
    if ($ok) { "  ok    $what" } else { "  FAIL  $what"; $script:fail++ }
}
function Get-State($vm) { (Get-Mem $vm $lbl['gstate'] 1)[0] }

# The music: the test tune's own variable `speed` tells its songs apart (song 1: 6, song 2: 7)
$tune = @{}
foreach ($l in Get-Content (Join-Path $build 'test-tune.lbl')) {
    $q = $l.Split(' '); if ($q.Count -ge 3) { $tune[$q[2].TrimStart('.')] = [Convert]::ToInt32($q[1], 16) }
}
function Get-Song($vm) {
    if (-not (Get-Mem $vm $lbl['m_on'] 1)[0]) { return 0 }
    return @{ 6 = 1; 7 = 2 }[[int](Get-Mem $vm $tune['speed'] 1)[0]]
}
$sid = [IO.File]::ReadAllBytes((Join-Path $build 'test-tune.sid'))
function Test-TuneInPlace($vm) {
    $want = $sid[0x7e..($sid.Length - 1)]
    $got = Get-Mem $vm 0x5900 64
    $vec = Get-Mem $vm 0x7e0a 4                                   # g_minit, g_mplay
    return ([Convert]::ToBase64String($got) -eq [Convert]::ToBase64String([byte[]]$want[0..63])) -and
        $vec[0] -eq 0x00 -and $vec[1] -eq 0x59 -and $vec[2] -eq 0x03 -and $vec[3] -eq 0x59
}

# Level header offsets (src/level_format.inc)
$START_X = 13; $START_Y = 14; $LEVEL_NUM = 42; $LEVEL_COUNT = 43; $TITLE = 45
$GOAL_X = 77; $GOAL_Y = 18                                        # the test level's flag

# The player starts on the flag: wait for the title, move the start, press fire
function Start-OnGoal($vm) {
    $x = $GOAL_X * 16; $y = ($GOAL_Y + 1) * 16 - 21               # (as level.inc works it out; PL_H = 21)
    Set-Mem $vm $lbl['lv_start_x'] ([byte[]](($x -band 255), ($x -shr 8)))
    Set-Mem $vm $lbl['lv_start_y'] ([byte[]](($y -band 255), ($y -shr 8)))
    Send-Input $vm $lbl['game_logic'] $lbl['joy'] 0x10
}

$prg = [IO.File]::ReadAllBytes((Join-Path $build 'engine.prg'))
$lvAt = 2 + $lbl['level_file'] - 0x801                            # the level block in the file

# --- 1. A game of one level: title, fire, goal -> THE END -> title; game over
"one level:"
$vm = Start-ViceMon "-autostartprgmode 1 -autostart `"$build\engine.prg`"" $Port
try {
    Check 'the title shows' (Wait-Mem $vm $lbl['gstate'] 1 30)
    Start-Sleep -Milliseconds 500
    Save-Shot $vm "$build\flow-title.png"
    Check 'the tune is copied to $5900' (Test-TuneInPlace $vm)
    Check "the title plays song 2 (playing: $(Get-Song $vm))" ((Get-Song $vm) -eq 2)
    Start-OnGoal $vm
    Check 'fire starts the game, the goal ends it: THE END' (Wait-Mem $vm $lbl['gstate'] 4 5)
    Check 'the music stops' ((Get-Song $vm) -eq 0)
    Save-Shot $vm "$build\flow-end.png"
    Check 'then the title again' (Wait-Mem $vm $lbl['gstate'] 1 10)

    # a new game (the start is still on the flag): fire held, let go, held again
    # (the title starts a game on a press it has seen begin: a let-go first)
    Send-Input $vm $lbl['game_logic'] $lbl['joy'] 0x10
    Send-Input $vm $lbl['game_logic'] $lbl['joy'] 0
    Send-Input $vm $lbl['game_logic'] $lbl['joy'] 0x10
    $st = Get-State $vm
    Check "a new game starts on fire (state $st)" ($st -in 0, 4)
    Check 'lives back to 3' ((Get-Mem $vm $lbl['lives'] 1)[0] -eq 3)
} finally { Stop-ViceMon $vm }

$vm = Start-ViceMon "-autostartprgmode 1 -autostart `"$build\engine.prg`"" $Port
try {
    $null = Wait-Mem $vm $lbl['gstate'] 1 30
    Send-Input $vm $lbl['game_logic'] $lbl['joy'] 0x10
    Check 'playing' (Wait-Mem $vm $lbl['gstate'] 0 5)
    Check "the level plays song 1 (playing: $(Get-Song $vm))" ((Get-Song $vm) -eq 1)
    Set-Mem $vm $lbl['lives'] ([byte[]](1))
    Set-Mem $vm $lbl['py'] ([byte[]](0, 0x0f))                    # far below the map: falls out
    Check 'the last life lost: GAME OVER' (Wait-Mem $vm $lbl['gstate'] 3 5)
    Check 'the music stops' ((Get-Song $vm) -eq 0)
    Save-Shot $vm "$build\flow-over.png"
    Check 'then the title again' (Wait-Mem $vm $lbl['gstate'] 1 10)
} finally { Stop-ViceMon $vm }

# --- 2. A game of two levels on a disk: level 1 is in the game file and on the
# disk as LEVEL 01; level 2 is LEVEL 02 and starts on its flag.
"two levels from a disk:"
# (the level files on the disk hold no tune: only the game file has it)
$musOfs = $prg[$lvAt + 68] + 256 * $prg[$lvAt + 69]
$level = $prg[$lvAt..($lvAt + $musOfs - 1)]
$level[68] = 0; $level[69] = 0
$game = [byte[]]$prg.Clone(); $game[$lvAt + $LEVEL_COUNT] = 2
$l1 = [byte[]]$level.Clone(); $l1[$LEVEL_COUNT] = 2
$l2 = [byte[]]$level.Clone(); $l2[$LEVEL_NUM] = 2; $l2[$LEVEL_COUNT] = 2
$l2[$START_X] = $GOAL_X; $l2[$START_Y] = $GOAL_Y
$tmp = Join-Path $build 'flow'
$null = New-Item -ItemType Directory -Force $tmp
$la = [byte[]](($lbl['level_data'] -band 255), ($lbl['level_data'] -shr 8))
[IO.File]::WriteAllBytes("$tmp\game.prg", $game)
[IO.File]::WriteAllBytes("$tmp\l1.prg", $la + $l1)
[IO.File]::WriteAllBytes("$tmp\l2.prg", $la + $l2)
$c1541 = (Get-ChildItem (Join-Path $root 'tools\vice') -Recurse -Filter c1541.exe | Select-Object -First 1).FullName
Remove-Item "$tmp\flow.d64" -ErrorAction SilentlyContinue
& $c1541 -format 'flow,01' d64 "$tmp\flow.d64" -write "$tmp\game.prg" 'game' -write "$tmp\l1.prg" 'level 01' -write "$tmp\l2.prg" 'level 02' | Out-Null

$drive = if ($TrueDrive) { '-drive8truedrive' } else { '+drive8truedrive -trapdevice8 -busdevice8' }
$wait = if ($TrueDrive) { 90 } else { 20 }
$vm = Start-ViceMon "$drive -autostart `"$tmp\flow.d64`"" $Port
try {
    Check 'the title shows' (Wait-Mem $vm $lbl['gstate'] 1 30)
    Start-OnGoal $vm
    Check 'level 1 complete' (Wait-Mem $vm $lbl['gstate'] 2 5)
    Save-Shot $vm "$build\flow-done.png"
    $ok = $false
    for ($t = 0; $t -lt $wait * 5 -and -not $ok; $t++) {
        Start-Sleep -Milliseconds 200
        $g = Get-Mem $vm 0x7e00 4                                 # g_dev, g_state, g_level, g_loaded
        $ok = $g[2] -eq 2 -and $g[3] -eq 2 -and (Get-State $vm) -in 0, 4
    }
    if (-not $ok) { "        (game vars {0}, state {1}, border {2})" -f (($g | % { '{0:x2}' -f $_ }) -join ' '), (Get-State $vm), ((Get-Mem $vm 0xd020 1)[0] -band 15) }
    Check 'LEVEL 02 loaded from the disk and started' $ok
    $lo = $lbl['__LOWCODE_LOAD__'] - 0x0801 + 2; $ln = $lbl['__LOWCODE_SIZE__']
    $want = ($prg[$lo..($lo + $ln - 1)] | % { '{0:x2}' -f $_ }) -join ''
    $have = ((Get-Mem $vm $lbl['__LOWCODE_RUN__'] $ln) | % { '{0:x2}' -f $_ }) -join ''
    Check "the code at `$0400 ($ln bytes: enemies' shots) is still in place" ($want -eq $have)
    Check 'the tune is still in place' (Test-TuneInPlace $vm)
    Check 'level 2 is the last: THE END' (Wait-Mem $vm $lbl['gstate'] 4 5)
    Check 'then the title, with LEVEL 01 loaded again' (Wait-Mem $vm $lbl['gstate'] 1 $wait)
    Check 'level 1 in memory' ((Get-Mem $vm ($lbl['level_data'] + $LEVEL_NUM) 1)[0] -eq 1)
    Check "the title plays song 2 again (playing: $(Get-Song $vm))" ((Get-Song $vm) -eq 2)
    Check 'the drive is remembered' ((Get-Mem $vm 0x7e00 1)[0] -eq 8)
} finally { Stop-ViceMon $vm }

if ($fail) { "$fail check(s) failed"; exit 1 }
'all game flow checks passed'
