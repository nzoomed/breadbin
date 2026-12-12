# sundown.ps1 - plays Sundown Gulch (games\sundown-gulch) in VICE: the title,
# jumps from the street to an awning and on to a roof (the town is built for a
# jump of 3 tiles), the jail door that ends level 1, and screenshots along
# Main Street (build\sundown-gulch\shot-*.png).
# Builds the game first (games\sundown-gulch\make.ps1); run build.ps1 before it.
param([int]$Port = 6520)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$out = Join-Path $root 'build\sundown-gulch'
. (Join-Path $PSScriptRoot 'vicemon.ps1')

& (Join-Path $root 'games\sundown-gulch\make.ps1')
if ($LASTEXITCODE) { exit 1 }

$lbl = @{}
foreach ($l in Get-Content (Join-Path $root 'build\engine.lbl')) {
    $q = $l.Split(' '); if ($q.Count -ge 3) { $lbl[$q[2].TrimStart('.')] = [Convert]::ToInt32($q[1], 16) }
}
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
# Jump straight up and land; returns the row the player then stands in (-1: in the air)
function Jump-Up($vm) {
    Hold $vm 1 30
    Hold $vm 0 60
    if (-not (Get-Mem $vm $lbl['on_ground'] 1 -Hold)[0]) { return -1 }
    $b = Get-Mem $vm $lbl['py'] 2 -Hold
    return ($b[0] + 256 * $b[1] + 20) / 16 - 1
}

# Main Street (level1.js): the saloon covers columns 32-41, its awning in row 7
# and its roof's edge in row 4; the jail's door is column 163, rows 8-9.
$game = Join-Path $out 'sundown-gulch.prg'
$prg = [IO.File]::ReadAllBytes($game)
$lvAt = 2 + $lbl['level_file'] - 0x801                            # the level block in the file
# The game with the player starting at tile (x, y), as the editor's "play from
# here" makes it: the start is in the level's header (src\level_format.inc), so
# the camera starts there too
function New-GameAt([int]$x, [int]$y, [string]$name) {
    $b = [byte[]]$prg.Clone()
    $b[$lvAt + 13] = $x -band 255; $b[$lvAt + 73] = $x -shr 8; $b[$lvAt + 14] = $y
    $f = Join-Path $out "test-$name.prg"
    [IO.File]::WriteAllBytes($f, $b)
    return $f
}
# Boots a game and starts it (fire on the title)
function Start-Game([string]$file) {
    $vm = Start-ViceMon "-autostartprgmode 1 -autostart `"$file`"" $Port
    if (-not (Wait-Mem $vm $lbl['gstate'] 1 30)) { Stop-ViceMon $vm; throw 'the title did not show' }
    Send-Input $vm $lbl['game_logic'] $lbl['joy'] 0
    Send-Input $vm $lbl['game_logic'] $lbl['joy'] 0x10
    Send-Input $vm $lbl['game_logic'] $lbl['joy'] 0
    return $vm
}

"Sundown Gulch:"
$vm = Start-ViceMon "-autostartprgmode 1 -autostart `"$game`"" $Port
try {
    Check 'the title shows' (Wait-Mem $vm $lbl['gstate'] 1 30)
    Start-Sleep -Milliseconds 500
    Save-Shot $vm "$out\shot-title.png"
} finally { Stop-ViceMon $vm }

# in front of the saloon, between its windows (no enemy near)
$vm = Start-Game (New-GameAt 35 9 'saloon')
try {
    Check 'the game starts' ((Get-Mem $vm $lbl['gstate'] 1)[0] -eq 0)
    Hold $vm 0 20
    $r = Jump-Up $vm
    Check "a jump from the street lands on the saloon's awning (row $r)" ($r -eq 6)
    Save-Shot $vm "$out\shot-awning.png"
    $r = Jump-Up $vm
    Check "a jump from the awning lands on its roof (row $r)" ($r -eq 3)
    Save-Shot $vm "$out\shot-roof.png"
} finally { Stop-ViceMon $vm }

# the jail's door
$vm = Start-Game (New-GameAt 163 9 'jail')
try {
    Check 'the jail door ends the level: THE END (a game of one level so far)' (Wait-Mem $vm $lbl['gstate'] 4 5)
    Save-Shot $vm "$out\shot-end.png"
} finally { Stop-ViceMon $vm }

# a look at a few places along the street
foreach ($s in @(@(2, 'start'), @(47, 'plaza'), @(90, 'hotel'), @(146, 'ambush'))) {
    $vm = Start-Game (New-GameAt $s[0] 9 $s[1])
    try {
        Start-Sleep -Milliseconds 1200
        Save-Shot $vm "$out\shot-$($s[1]).png"
    } finally { Stop-ViceMon $vm }
}
Remove-Item "$out\test-*.prg"

if ($fail) { "FAILED: $fail"; exit 1 }
'ALL PASSED'
