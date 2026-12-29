# drips.ps1 - water dripping from the roof in level 11 of Sundown Gulch (a falling drop: src\anim.inc), frame by frame in
# VICE: three drops, each one character at a time down to its splash, then the pause; the rock behind stays as it was.
# Run build.ps1 and games\sundown-gulch\make.ps1 first. Pictures: build\sundown-gulch\drip-<PAL or NTSC>-<n>.png
#   .\tests\drips.ps1 [-Std PAL]      (two can run at once, each with its own -Port)
param([int]$Port = 6544, [string]$Std = 'PAL', [int]$Level = 11)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$out = Join-Path $root 'build\sundown-gulch'
. (Join-Path $PSScriptRoot 'vicemon.ps1')
$lbl = @{}
foreach ($l in Get-Content (Join-Path $root 'build\engine.lbl')) {
    $q = $l.Split(' '); if ($q.Count -ge 3) { $lbl[$q[2].TrimStart('.')] = [Convert]::ToInt32($q[1], 16) }
}
$lvAt = 2 + $lbl['level_file'] - 0x801
$fail = 0
function Check([string]$what, [bool]$ok) { if ($ok) { "  ok    $what" } else { "  FAIL  $what"; $script:fail++ } }
$p = (Get-Content -Raw (Join-Path $root 'games\sundown-gulch\sundown-gulch.c64proj') | ConvertFrom-Json).project
$set = $p.tileSets[$p.levels[$Level - 1].tileSet]
$an = -1; for ($i = 0; $i -lt $set.anims.Count; $i++) { if (@($set.anims[$i].frames).Count -eq 1) { $an = $i } }
if ($an -lt 0) { throw "level $Level has no drips" }
$hex = $set.anims[$an].frames[0]
$bytes = [byte[]]@(for ($i = 0; $i -lt 32; $i += 2) { [Convert]::ToByte($hex.Substring($i, 2), 16) })
$len = $bytes[6]; $wait = $bytes[7] * $(if ($Std -eq 'NTSC') { 1.2 } else { 1 });    # (NTSC: the game rests every 6th frame)
$first = $set.anims[$an].firstChar + 1; $delay = $set.anims[$an].delay
$rock = @(for ($c = 0; $c -lt $len; $c++) { $set.chars[$first + $c] })
$b = [IO.File]::ReadAllBytes((Join-Path $out "level-$Level.prg"))
$b[$lvAt + 13] = 5; $b[$lvAt + 73] = 0; $b[$lvAt + 14] = 10            # (3 tiles from the first drip)
$b[$lvAt + 44] = $b[$lvAt + 44] -bor 1                                 # LF_FLAGS: play at once, no title
$b[$lvAt + $b[$lvAt + 28] + 256 * $b[$lvAt + 29]] = 0xff               # (no enemies)
$f = Join-Path $out "test-drips-$Port.prg"; [IO.File]::WriteAllBytes($f, $b)
$vm = Start-ViceMon "-$($Std.ToLower()) -autostartprgmode 1 -autostart `"$f`"" $Port
# one frame: $at = which of the characters doesn't show the rock alone (0 none, 1 the top one), $odd = more than one, or not the drop
function Step {
    if (-not (Stop-At $vm $lbl['game_logic'])) { throw 'the game stopped' }
    $m = Get-Mem $vm (0x4800 + 8 * $first) (8 * $len) -Hold
    $script:at = 0; $script:odd = $false
    for ($c = 0; $c -lt $len; $c++) {
        $h = ''; for ($k = 0; $k -lt 8; $k++) { $h += '{0:x2}' -f $m[8 * $c + $k] }
        if ($h -eq $rock[$c]) { continue }
        if ($at) { $script:odd = $true }
        $script:at = $c + 1; $from = $(if ($at -eq $len) { 8 } else { 0 })
        for ($k = 0; $k -lt 8; $k++) {
            $w = [Convert]::ToByte($rock[$c].Substring(2 * $k, 2), 16); if ($k -ge 2) { $w = $w -bxor $bytes[$from + $k - 2] }
            if ($m[8 * $c + $k] -ne $w) { $script:odd = $true }
        }
    }
}
try {
    if (-not (Stop-At $vm $lbl['game_logic'] 60)) { throw 'the game did not start' }
    for ($t = 0; $t -lt 300; $t++) { Step; if ($at -eq $len) { break } }     # (the first one, to its splash)
    while ($at) { Step }
    foreach ($drop in 0..3) {
        $gap = 1; $way = @(); $stay = @(); $bad = 0
        while ($true) { Step; if ($at) { break }; $gap++; if ($gap -gt 300) { throw 'no drop came' } }
        while ($at) {
            if ($odd) { $bad++ }
            if (-not $way.Count -or $way[-1] -ne $at) { $way += $at; $stay += 1 } else { $stay[-1]++ }
            if (($drop -eq 2 -and $at -eq 3 -and $stay[-1] -eq 1) -or ($drop -eq 3 -and $at -eq $len -and $stay[-1] -eq 4)) { Save-Shot $vm (Join-Path $out "drip-$Std-$($drop - 1).png") }
            Step
        }
        if ($drop -ge 2) { continue }                                        # (the pictures let some frames by)
        Check "$Std drop $($drop + 1): characters $($way -join ' '); wrong pictures $bad" (($way -join ' ') -eq ((1..$len) -join ' ') -and -not $bad)
        $most = ($stay[0..($len - 2)] | Measure-Object -Maximum).Maximum
        Check "$Std   at most $most frames each, the splash $($stay[-1]), after $gap frames of nothing" ($most -le $delay + 2 -and $stay[-1] -ge 5 -and $stay[-1] -le 10 -and [math]::Abs($gap - $wait) -le 4)
    }
} finally { Stop-ViceMon $vm }
if ($fail) { "FAILED: $fail"; exit 1 }
'ALL PASSED'
