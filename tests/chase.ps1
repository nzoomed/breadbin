# chase.ps1 - the bandits (behaviour chase) and a sheriff standing above them, frame by frame in VICE: in level 7 of Sundown
# Gulch, on the step after the timber lift, 3 tiles over a bandit. He must walk to and fro, and be away from where the sheriff
# lands often and long enough to come down; once the sheriff is down he comes after him. Run build.ps1 and
# games\sundown-gulch\make.ps1 first.
#   .\tests\chase.ps1 [-Std PAL]      (two can run at once, each with its own -Port)
param([int]$Port = 6534, [string]$Std = 'PAL')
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
function Put($vm, [int]$addr, [byte[]]$bytes) {
    $end = $addr + $bytes.Length - 1
    $null = Send-Cmd $vm 0x02 ([byte[]](0, ($addr -band 255), ($addr -shr 8), ($end -band 255), ($end -shr 8), 0, 0, 0) + $bytes)
}
function B($vm, [string]$n, [int]$i = 0) { (Get-Mem $vm ($lbl[$n] + $i) 1 -Hold)[0] }
function W($vm, [string]$n) { $b = Get-Mem $vm $lbl[$n] 2 -Hold; $b[0] + 256 * $b[1] }
$b = [IO.File]::ReadAllBytes((Join-Path $out 'level-7.prg'))
$b[$lvAt + 13] = 126; $b[$lvAt + 73] = 0; $b[$lvAt + 14] = 7
$b[$lvAt + 44] = $b[$lvAt + 44] -bor 1                # LF_FLAGS: play at once, no title
$f = Join-Path $out "test-chase-$Port.prg"; [IO.File]::WriteAllBytes($f, $b)
$vm = Start-ViceMon "-$($Std.ToLower()) -autostartprgmode 1 -autostart `"$f`"" $Port
# one frame, the joystick's bits held; then $x, $y, $on (the sheriff) and $e, $ey (the bandit)
function Step([int]$bits) {
    Put $vm $lbl['joy'] ([byte[]]((-bnot $bits) -band 255)); Put $vm $lbl['invul'] ([byte[]](200))
    if (-not (Stop-At $vm $lbl['game_logic'])) { throw 'the game stopped' }
    $script:x = W $vm 'px'; $script:y = W $vm 'py'; $script:on = B $vm 'on_ground'
    if ($slot -ge 0) { $z = Get-Mem $vm $lbl['e_xl'] 80 -Hold; $script:e = $z[$slot] + 256 * $z[16 + $slot]; $script:ey = $z[48 + $slot] + 256 * $z[64 + $slot] }
}
$slot = -1
try {
    if (-not (Stop-At $vm $lbl['game_logic'] 60)) { throw 'the game did not start' }
    for ($t = 0; $t -lt 10; $t++) { Step 0 }
    # the nearest chaser
    $z = Get-Mem $vm $lbl['e_type'] 80 -Hold; $beh = Get-Mem $vm $lbl['et_beh'] 4 -Hold; $near = 9999
    for ($i = 0; $i -lt 16; $i++) { $d = [math]::Abs($z[48 + $i] + 256 * $z[64 + $i] - $x); if ($z[16 + $i] -eq 1 -and $beh[$z[$i]] -eq 3 -and $d -lt $near) { $near = $d; $slot = $i } }
    if ($slot -lt 0) { throw 'no bandit' }
    Step 0
    Check "$Std the sheriff stands $($ey + 16 - $y - 20) pixels above the bandit, $near away" ($on -and $ey - $y -ge 28 -and $near -lt 60)
    $land = 127 * 16 + 4                                  # (where he comes down, off the step)
    $min = 9999; $max = 0; $away = 0; $long = 0; $run = 0; $n = 700
    for ($t = 0; $t -lt $n; $t++) {
        Step 0; if ($e -lt $min) { $min = $e }; if ($e -gt $max) { $max = $e }
        if ([math]::Abs($e - $land) -gt 40) { $away++; $run++; if ($run -gt $long) { $long = $run } } else { $run = 0 }
    }
    Check "$Std he walks to and fro over $($max - $min) pixels; in $n frames the landing is free $away, $long at once" ($max - $min -ge 48 -and $away -ge $n / 3 -and $long -ge 60)
    # down, while he is away: he comes
    for ($t = 0; $t -lt 700 -and [math]::Abs($e - $land) -le 40; $t++) { Step 0 }
    for ($t = 0; $t -lt 60 -and -not ($y -gt 130 -and $on); $t++) { Step $(if ($x -lt $land) { 8 } else { 0 }) }
    $d0 = [math]::Abs($e - $x)
    Check "$Std the sheriff comes down beside him ($d0 pixels away)" ($on -and $d0 -gt 16)
    for ($t = 0; $t -lt 300 -and [math]::Abs($e - $x) -gt 6; $t++) { Step 0 }
    Check "$Std and he comes after him ($t frames)" ($t -lt 300)
} finally { Stop-ViceMon $vm }
if ($fail) { "FAILED: $fail"; exit 1 }
'ALL PASSED'
