# lift.ps1 - the timber lift in level 7 of Sundown Gulch (rides.ps1 has the ore cart), frame by frame in VICE. The sheriff
# steps onto it at the bottom, rides up and down again without moving against it, jumps on it going up and going down,
# steps off onto the cliff, comes back down the chain without it, and is not hurt when it comes down on him in its pit, and
# gets out on it. Run build.ps1 and games\sundown-gulch\make.ps1 first. Pictures: build\sundown-gulch\lift-<PAL or NTSC>-<n>.png
#   .\tests\lift.ps1 [-Std PAL]      (two can run at once, each with its own -Port)
param([int]$Port = 6532, [string]$Std = 'PAL', [int]$Level = 7)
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
$p = (Get-Content -Raw (Join-Path $root 'games\sundown-gulch\sundown-gulch.c64proj') | ConvertFrom-Json).project
$L = $p.levels[$Level - 1]
$type = [int]($L.types.PSObject.Properties | Where-Object { $_.Value -and $_.Value.behaviour -eq 4 } | Select-Object -First 1).Name
$o = $L.objects | Where-Object { $_.type -eq $type } | Select-Object -First 1
$low = $o.y + 2 * $o.travel                           # (the row it goes down to)
$from = $o.x - 2
$b = [IO.File]::ReadAllBytes((Join-Path $out "level-$Level.prg"))
$b[$lvAt + 13] = $from -band 255; $b[$lvAt + 73] = $from -shr 8; $b[$lvAt + 14] = $low - 1
$b[$lvAt + 44] = $b[$lvAt + 44] -bor 1                # LF_FLAGS: play at once, no title
$f = Join-Path $out "test-lift-$Port.prg"; [IO.File]::WriteAllBytes($f, $b)
$vm = Start-ViceMon "-$($Std.ToLower()) -autostartprgmode 1 -autostart `"$f`"" $Port
# one frame, the joystick's bits held; then $script: x, y (the sheriff), c (the lift's top), cam, camv, on (standing), r (the slot he rides)
function Step([int]$bits) {
    Put $vm $lbl['joy'] ([byte[]]((-bnot $bits) -band 255)); if (-not $bare -and -not ($script:n++ % 50)) { Put $vm $lbl['invul'] ([byte[]](255)) }
    if (-not (Stop-At $vm $lbl['game_logic'])) { throw 'the game stopped' }
    $z = Get-Mem $vm 0 256 -Hold                       # (one read of the zero page)
    $a = $lbl['px']; $script:x = $z[$a] + 256 * $z[$a + 1]; $a = $lbl['py']; $script:y = $z[$a] + 256 * $z[$a + 1]
    $a = $lbl['camx']; $script:cam = $z[$a] + 256 * $z[$a + 1]; $a = $lbl['camy']; $script:camv = $z[$a] + 256 * $z[$a + 1]; $script:on = $z[$lbl['on_ground']]
    $script:r = $z[$lbl['rider']]; $e = Get-Mem $vm $lbl['e_yl'] 32 -Hold
    if ($slot -ge 0) { $script:c = $e[$slot] + 256 * $e[16 + $slot] }
}
# a checkpoint that counts and doesn't stop; its hits so far
function Add-Counter($vm, [int]$addr) {
    $d = Send-Cmd $vm 0x12 ([byte[]](($addr -band 255), ($addr -shr 8), ($addr -band 255), ($addr -shr 8), 0, 1, 4, 0, 0))
    return ,[byte[]]$d[0..3]
}
function Get-Count($vm, [byte[]]$id) { [BitConverter]::ToInt32((Send-Cmd $vm 0x11 $id), 13) }
function Find-Lift { $st = Get-Mem $vm $lbl['e_state'] 16 -Hold; for ($i = 0; $i -lt 16; $i++) { if ($st[$i] -eq 3) { $script:slot = $i } } }
$slot = -1; $mid = $o.x * 16 + 2; $bottom = $low * 16; $high = $o.y * 16; $cliff = $high + 16
function Walk-To([int]$to, [int]$max = 120) { for ($i = 0; $i -lt $max -and [math]::Abs($x - $to) -gt 2; $i++) { Step $(if ($x -lt $to) { 8 } else { 4 }) }; Step 0 }
function Wait-Lift([int]$at, [int]$dir) { $was = $c; for ($i = 0; $i -lt 400; $i++) { Step 0; $d = $c - $was; $was = $c; if ($d -eq $dir -and $c -eq $at) { return } }; throw "the lift did not come to $at" }
# rides on for some frames: how often out of step, not standing, more than a pixel on the screen at once
function Ride([int]$frames, [string]$what) {
    $d = $x - $mid; $x0 = $x; $slip = 0; $air = 0; $shake = 0; $way = 0; $last = $y - $camv
    $n1 = Add-Counter $vm $lbl['flip_irq']; $n2 = Add-Counter $vm $lbl['game_logic']
    for ($i = 0; $i -lt $frames; $i++) {
        $was = $c; Step 0; $way += [math]::Abs($c - $was)
        if ($y -ne $c - 20 -or $x -ne $x0) { $slip++ }; if (-not $on -or $r -ne $slot) { $air++ }
        $s = $y - $camv; if ([math]::Abs($s - $last) -gt 2) { $shake++ }; $last = $s
    }
    $shown = Get-Count $vm $n1; $ran = Get-Count $vm $n2
    Check "$Std ${what}: carried $way pixels in $frames frames; out of step in $slip, not standing in $air, jerks $shake; the game ran $ran of $shown" ($way -ge $frames - 2 -and -not $slip -and -not $air -and -not $shake -and $shown - $ran -le 3)
}
function Hop([string]$what) {
    $up = 0; Step 1; for ($t = 0; $t -lt 90; $t++) { Step $(if ($t -lt 4) { 1 } else { 0 }); if (-not $on) { $up++ } elseif ($up) { break } }
    Check "$Std a small jump going ${what}: $up frames up, on it again: $($r -eq $slot)" ($up -gt 5 -and $r -eq $slot -and $y -eq $c - 20)
}
try {
    if (-not (Stop-At $vm $lbl['game_logic'] 60)) { throw 'the game did not start' }
    for ($t = 0; $t -lt 20; $t++) { Step 0 }
    Find-Lift
    Check "$Std the lift is there (slot $slot)" ($slot -ge 0)
    if ($slot -lt 0) { throw 'no lift' }
    $lives = B $vm 'lives'; $hearts = B $vm 'hearts'
    Walk-To ($o.x * 16 - 14)
    Wait-Lift ($bottom - 12) 1
    Walk-To $mid; for ($t = 0; $t -lt 4; $t++) { Step 0 }
    Check "$Std he steps onto it at the bottom (lift $c, feet $($y + 20))" ($r -eq $slot -and $on)
    while ($c -ge $bottom - 4) { Step 0 }
    Ride 30 'up'; Put $vm $lbl['invul'] ([byte[]](0)); Step 0; Step 0; Save-Shot $vm (Join-Path $out "lift-$Std-1.png"); Step 0
    Hop 'up'
    Wait-Lift $high -1
    Ride 6 'over the top'; Put $vm $lbl['invul'] ([byte[]](0)); Step 0; Step 0; Save-Shot $vm (Join-Path $out "lift-$Std-2.png"); Step 0
    Ride 40 'down'
    Hop 'down'
    if ($r -ne $slot) { throw 'he fell off' }
    Wait-Lift ($high + 4) -1
    for ($t = 0; $t -lt 60 -and $x -lt $o.x * 16 + 20; $t++) { Step 8 }; for ($t = 0; $t -lt 20 -and -not $on; $t++) { Step 0 }; Step 0
    Check "$Std off it onto the cliff (feet $($y + 20), top $cliff)" ($on -and $r -eq 255 -and $y -eq $cliff - 20)
    # back over the edge while it is at the bottom: down into its pit, nothing hurts
    Wait-Lift ($bottom - 4) -1
    Walk-To $mid; for ($t = 0; $t -lt 90 -and -not $on; $t++) { Step 0 }
    Check "$Std from the cliff onto it on its way up (slot $r)" ($r -eq $slot)
    # into the pit under it
    Wait-Lift ($bottom - 12) 1; Walk-To ($o.x * 16 - 24); Wait-Lift ($high + 20) -1
    Walk-To $mid; for ($t = 0; $t -lt 30; $t++) { Step 0 }
    Check "$Std in the pit without it (feet $($y + 20))" ($on -and $r -eq 255 -and $y + 20 -eq $bottom + 16)
    Put $vm $lbl['invul'] ([byte[]](0)); $bare = $true              # (from here on he can be hurt)
    Wait-Lift $bottom 1; Save-Shot $vm (Join-Path $out "lift-$Std-3.png")
    Check "$Std it comes down on him: unhurt" ((B $vm 'lives') -eq $lives -and (B $vm 'hearts') -eq $hearts)
    for ($t = 0; $t -lt 90; $t++) { Step $(if ($t -lt 30) { 1 } else { 0 }); if ($t -gt 12 -and $on) { break } }   # (a full jump: the lift has a start on him)
    Check "$Std a jump, and he stands on it" ($r -eq $slot)
} finally { Stop-ViceMon $vm }
if ($fail) { "FAILED: $fail"; exit 1 }
'ALL PASSED'
