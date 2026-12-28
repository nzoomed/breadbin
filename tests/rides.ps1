# rides.ps1 - what the sheriff rides on (the ore cart in level 3 of Sundown Gulch), frame by frame in VICE. He waits at
# the shaft, walks onto the cart, rides over without moving against it, jumps on it on the way, and walks off on the
# other side; then he walks into the shaft without it (a life lost). Run build.ps1 and games\sundown-gulch\make.ps1 first.
# Pictures: build\sundown-gulch\ride-<PAL or NTSC>-<n>.png
#   .\tests\rides.ps1 [-Std PAL]      (two can run at once, each with its own -Port)
param([int]$Port = 6540, [string]$Std = 'PAL', [int]$Level = 3)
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
$wall = $o.x + 2 * $o.travel + 1                      # (the far side)
$from = $o.x - 2
$b = [IO.File]::ReadAllBytes((Join-Path $out "level-$Level.prg"))
$b[$lvAt + 13] = $from -band 255; $b[$lvAt + 73] = $from -shr 8; $b[$lvAt + 14] = $o.y - 1
$b[$lvAt + 44] = $b[$lvAt + 44] -bor 1                # LF_FLAGS: play at once, no title
$f = Join-Path $out "test-ride-$Port.prg"; [IO.File]::WriteAllBytes($f, $b)
$vm = Start-ViceMon "-$($Std.ToLower()) -autostartprgmode 1 -autostart `"$f`"" $Port
# one frame, the joystick's bits held; then $script: x, y (the sheriff), c, cy (the cart), cam, on (standing), r (the slot he rides)
function Step([int]$bits) {
    Put $vm $lbl['joy'] ([byte[]]((-bnot $bits) -band 255)); if (-not ($script:n++ % 50)) { Put $vm $lbl['invul'] ([byte[]](255)) }
    if (-not (Stop-At $vm $lbl['game_logic'])) { throw 'the game stopped' }
    $z = Get-Mem $vm 0 256 -Hold                       # (one read of the zero page)
    $a = $lbl['px']; $script:x = $z[$a] + 256 * $z[$a + 1]; $a = $lbl['py']; $script:y = $z[$a] + 256 * $z[$a + 1]
    $a = $lbl['camx']; $script:cam = $z[$a] + 256 * $z[$a + 1]; $script:on = $z[$lbl['on_ground']]
    $e = Get-Mem $vm $lbl['e_xl'] ($lbl['rider'] - $lbl['e_xl'] + 1) -Hold; $script:r = $e[$e.Length - 1]
    if ($slot -ge 0) { $script:c = $e[$slot] + 256 * $e[$lbl['e_xh'] - $lbl['e_xl'] + $slot] }
}
# a checkpoint that counts and doesn't stop; its hits so far
function Add-Counter($vm, [int]$addr) {
    $d = Send-Cmd $vm 0x12 ([byte[]](($addr -band 255), ($addr -shr 8), ($addr -band 255), ($addr -shr 8), 0, 1, 4, 0, 0))
    return ,[byte[]]$d[0..3]
}
function Get-Count($vm, [byte[]]$id) { [BitConverter]::ToInt32((Send-Cmd $vm 0x11 $id), 13) }
function Find-Cart { $st = Get-Mem $vm $lbl['e_state'] 16 -Hold; for ($i = 0; $i -lt 16; $i++) { if ($st[$i] -eq 3) { $script:slot = $i } } }
$slot = -1; $edge = $o.x * 16
try {
    if (-not (Stop-At $vm $lbl['game_logic'] 60)) { throw 'the game did not start' }
    for ($t = 0; $t -lt 20; $t++) { Step 0 }
    Find-Cart
    Check "$Std the cart is there (slot $slot)" ($slot -ge 0)
    if ($slot -lt 0) { throw 'no cart' }
    $top = $o.y * 16 - 20
    # to the edge, and wait there for the cart to come back
    for ($t = 0; $t -lt 60 -and $x + 6 -lt $edge - 14; $t++) { Step 8 }
    Step 0; $was = $c
    for ($t = 0; $t -lt 900; $t++) { Step 0; if ($c -lt $was -and $c -le $edge + 4) { break }; $was = $c }
    Check "$Std it comes back to him after $t frames" ($t -lt 900)
    if ($t -ge 900) { throw 'it never came' }
    for ($t = 0; $t -lt 60 -and $x + 6 -lt $c + 7; $t++) { Step 8 }
    for ($t = 0; $t -lt 25; $t++) { Step 0 }
    Check "$Std he walks onto it (cart $c, sheriff $x)" ($r -eq $slot -and $on)
    $d = $x - $c; $moved = 0; $slip = 0; $air = 0; $shake = 0; $c0 = $c; $lastS = $x - $cam; $frames = 0
    $n1 = Add-Counter $vm $lbl['flip_irq']; $n2 = Add-Counter $vm $lbl['game_logic']
    for ($t = 0; $t -lt 70; $t++) {
        $was = $c; Step 0; $frames++
        if ($x - $c -ne $d) { $slip++ }; if (-not $on -or $r -ne $slot -or $y -ne $top) { $air++ }; $moved += [math]::Abs($c - $was)
        $s = $x - $cam; if ([math]::Abs($s - $lastS) -gt 1) { $shake++ }; $lastS = $s
        if ($t -eq 40) { Save-Shot $vm (Join-Path $out "ride-$Std-1.png") }
    }
    Check "$Std carried $moved pixels in $frames frames: out of step with it in $slip, not standing in $air, jerks on the screen $shake" ($moved -ge 50 -and -not $slip -and -not $air -and -not $shake)
    $shown = Get-Count $vm $n1; $ran = Get-Count $vm $n2
    Check "$Std riding, with the view moving: the game ran $ran of the screen's $shown frames" ($shown -gt 50 -and $shown - $ran -le 3)
    # a jump straight up, and back onto it (it goes on under him)
    $up = 0; Step 1; for ($t = 0; $t -lt 60; $t++) { Step $(if ($t -lt 4) { 1 } else { 0 }); if (-not $on) { $up++ } elseif ($up) { break } }
    Check "$Std a small jump on it: $up frames up, on it again: $($r -eq $slot)" ($up -gt 5 -and $r -eq $slot)
    # to the other side, and off
    for ($t = 0; $t -lt 400 -and $r -eq $slot; $t++) { $was = $c; Step 0; if ($c -lt $was) { break } }
    Save-Shot $vm (Join-Path $out "ride-$Std-2.png")
    for ($t = 0; $t -lt 90 -and $x -lt $wall * 16 + 8; $t++) { Step 8 }; Step 0
    Check "$Std off it on the other side, standing at column $([math]::Floor($x / 16)) of $wall" ($on -and $r -eq 255 -and $x -ge $wall * 16 -and $y -eq $top)
    # back, and into the shaft while the cart is away
    for ($t = 0; $t -lt 400; $t++) { Step 0; if ($c -lt $edge + 80) { break } }
    $lives = B $vm 'lives'
    for ($t = 0; $t -lt 200; $t++) { Step 4; if ((B $vm 'lives') -ne $lives) { break } }
    Check "$Std into the shaft without it: lives $lives to $(B $vm 'lives')" ((B $vm 'lives') -eq $lives - 1)
    Find-Cart; for ($t = 0; $t -lt 20; $t++) { Step 0; if ($t -eq 10) { Find-Cart } }
    Check "$Std then the cart is at its place again, he at the start" ($on -and [math]::Abs($c - $edge) -lt 40)
} finally { Stop-ViceMon $vm }
if ($fail) { "FAILED: $fail"; exit 1 }
'ALL PASSED'
