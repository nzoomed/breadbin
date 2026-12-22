# Test the editor's level code in headless Edge: importing the test level and
# exporting it again must give the same bytes as the assembler build.
#   .\tests\editor_roundtrip.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
# the test level with shooting on (build.ps1 -Shoot), then the plain one
& "$root\build.ps1" -Shoot
if ($LASTEXITCODE) { throw 'the build failed' }
if ($LASTEXITCODE) { exit 1 }
$shootLevel = [IO.File]::ReadAllBytes("$root\build\level.bin")
& "$root\build.ps1"
if ($LASTEXITCODE) { throw 'the build failed' }
if ($LASTEXITCODE) { exit 1 }

# the assembler-built game, for comparison
$game = [IO.File]::ReadAllBytes("$root\build\engine.prg")
[IO.File]::WriteAllText("$root\build\test-game.js",
    "window.TEST_GAME_B64 = '" + [Convert]::ToBase64String($game) + "';`n" +
    "window.TEST_SID_B64 = '" + [Convert]::ToBase64String([IO.File]::ReadAllBytes("$root\build\test-tune.sid")) + "';`n" +
    "window.SHOOT_LEVEL_B64 = '" + [Convert]::ToBase64String($shootLevel) + "';`n")

$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
          "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { Write-Host 'Microsoft Edge not found'; exit 1 }

$profile = Join-Path $env:TEMP 'c64-editor-test-profile'
$page = 'file:///' + ("$root\tests\editor\roundtrip.html" -replace '\\', '/')
# Edge logs harmless messages to stderr; don't let them stop the script
$ErrorActionPreference = 'Continue'
$dom = & $edge --headless=new --disable-gpu --no-first-run --user-data-dir="$profile" `
    --allow-file-access-from-files --virtual-time-budget=5000 --dump-dom $page 2>$null | Out-String

$m = [regex]::Match($dom, '<pre id="out">([\s\S]*?)</pre>')
if (-not $m.Success -or -not $m.Groups[1].Value.Trim()) { Write-Host 'The test page produced no result:'; $dom; exit 1 }
$text = [Net.WebUtility]::HtmlDecode($m.Groups[1].Value)
$text
# an edited level, made by the editor's code, to try in VICE
$g = [regex]::Match($dom, '<pre id="game">([A-Za-z0-9+/=]+)</pre>')
if ($g.Success) {
    [IO.File]::WriteAllBytes("$root\build\editor-edited.prg", [Convert]::FromBase64String($g.Groups[1].Value))
    'Wrote build\editor-edited.prg (an edited test level: brick wall above the start, an extra walker, blinking ? blocks, a hat on the player, floaty physics, fast yellow walkers)'
}
if ($text -notmatch 'ALL PASSED') { exit 1 }

# The disk image of the edited game: VICE's own disk tool must list it and read
# the game back, byte for byte, and VICE must boot the game from it (drive emulated).
$d = [regex]::Match($dom, '<pre id="disk">([A-Za-z0-9+/=]+)</pre>')
if (-not $d.Success) { 'FAIL the test page made no disk image'; exit 1 }
$disk = "$root\build\editor-test.d64"
[IO.File]::WriteAllBytes($disk, [Convert]::FromBase64String($d.Groups[1].Value))
$viceBin = Split-Path (Get-ChildItem "$root\tools\vice" -Recurse -Filter x64sc.exe | Select-Object -First 1).FullName
$back = "$root\build\editor-test-from-disk.prg"
Remove-Item $back -ErrorAction SilentlyContinue
$list = & "$viceBin\c1541.exe" -attach $disk -list -read 'editor test' $back 2>&1 | Out-String
$ok = $list -match '"editor test\s*"\s+01' -and $list -match '"editor test"\s+prg' -and $list -match '\d+ blocks free' -and (Test-Path $back) -and
      ([Convert]::ToBase64String([IO.File]::ReadAllBytes($back)) -eq [Convert]::ToBase64String([IO.File]::ReadAllBytes("$root\build\editor-edited.prg")))
if ($ok) { 'PASS c1541 lists the disk and reads the game back, byte for byte (build\editor-test.d64)' }
else { 'FAIL c1541 does not read the disk as expected:'; $list; exit 1 }
# the game's two levels are on it too, and VICE's validate (which rebuilds the BAM) changes nothing
$copy = "$root\build\editor-test-validate.d64"
Copy-Item $disk $copy -Force
$v = & "$viceBin\c1541.exe" -attach $copy -validate 2>&1 | Out-String
$same = [Convert]::ToBase64String([IO.File]::ReadAllBytes($copy)) -eq [Convert]::ToBase64String([IO.File]::ReadAllBytes($disk))
if ($list -match '"level 01"\s+prg' -and $list -match '"level 02"\s+prg' -and $same) { 'PASS the disk holds LEVEL 01 and LEVEL 02, and validating it changes nothing' }
else { 'FAIL the level files or the BAM:'; $list; $v; exit 1 }

$shot = "$root\build\editor-test-disk.png"
# (90 million cycles: a 22 KB game takes about 70 million to load at the 1541's own speed and start)
Remove-Item $shot -ErrorAction SilentlyContinue
$v = Start-Process "$viceBin\x64sc.exe" -PassThru -WindowStyle Minimized -ArgumentList (
    "-default -sounddev dummy -warp -drive8truedrive -autostart `"$disk`" -limitcycles 90000000 -exitscreenshot `"$shot`"")
$v.WaitForExit(120000) | Out-Null
$colours = 0
if (Test-Path $shot) {
    Add-Type -AssemblyName System.Drawing
    $bmp = New-Object Drawing.Bitmap $shot; $seen = @{}
    for ($y = 0; $y -lt $bmp.Height; $y += 4) { for ($x = 0; $x -lt $bmp.Width; $x += 4) { $seen[$bmp.GetPixel($x, $y).ToArgb()] = 1 } }
    $bmp.Dispose(); $colours = $seen.Count
}
if ($colours -ge 6) { "PASS VICE boots the game from the disk (screenshot build\editor-test-disk.png, $colours colours)" }
else { 'FAIL VICE did not boot the game from the disk'; exit 1 }

# The same game on an EasyFlash cartridge: VICE must start it at power-on
# (tests\cartridge.ps1 plays it further: the levels from the cartridge)
$c = [regex]::Match($dom, '<pre id="crt">([A-Za-z0-9+/=]+)</pre>')
if (-not $c.Success) { 'FAIL the test page made no cartridge'; exit 1 }
$crt = "$root\build\editor-test.crt"
[IO.File]::WriteAllBytes($crt, [Convert]::FromBase64String($c.Groups[1].Value))
$shot = "$root\build\editor-test-crt.png"
Remove-Item $shot -ErrorAction SilentlyContinue
$v = Start-Process "$viceBin\x64sc.exe" -PassThru -WindowStyle Minimized -ArgumentList (
    "-default -sounddev dummy -warp -cartcrt `"$crt`" -limitcycles 10000000 -exitscreenshot `"$shot`"")
$v.WaitForExit(60000) | Out-Null
$colours = 0
if (Test-Path $shot) {
    $bmp = New-Object Drawing.Bitmap $shot; $seen = @{}
    for ($y = 0; $y -lt $bmp.Height; $y += 4) { for ($x = 0; $x -lt $bmp.Width; $x += 4) { $seen[$bmp.GetPixel($x, $y).ToArgb()] = 1 } }
    $bmp.Dispose(); $colours = $seen.Count
}
if ($colours -ge 6) { "PASS VICE starts the game from the cartridge (build\editor-test.crt; screenshot build\editor-test-crt.png, $colours colours)" }
else { 'FAIL VICE did not start the game from the cartridge'; exit 1 }

# A level with a smaller map (50 x 14 tiles): the engine must unpack the
# columns around the camera into the map strips exactly as the editor expects
# (map column c in place c & 63 of each 104-byte row, places 0-39 also in
# 64-103; stream.inc).
$sm = [regex]::Match($dom, '<pre id="small">([A-Za-z0-9+/=]+)</pre>')
$smm = [regex]::Match($dom, '<pre id="smallmap">([A-Za-z0-9+/=]+)</pre>')
if (-not ($sm.Success -and $smm.Success)) { 'FAIL the test page made no game with a small map'; exit 1 }
[IO.File]::WriteAllBytes("$root\build\editor-small.prg", [Convert]::FromBase64String($sm.Groups[1].Value))
$want = [Convert]::FromBase64String($smm.Groups[1].Value)
$lbl = @{}
foreach ($l in Get-Content "$root\build\engine.lbl") {
    $q = $l.Split(' '); if ($q.Count -ge 3) { $lbl[$q[2].TrimStart('.')] = [Convert]::ToInt32($q[1], 16) }
}
. "$PSScriptRoot\vicemon.ps1"
$vm = Start-ViceMon "-warp -autostartprgmode 1 -autostart `"$root\build\editor-small.prg`"" 6515
try {
    Start-Sleep 4
    $chars = Get-Mem $vm 0x8000 (28 * 104); $cols = Get-Mem $vm (256 * (Get-Mem $vm $lbl['colmap_hi'] 1)[0]) (28 * 104)
    $rs = Get-Mem $vm $lbl['sm_rs'] 2
} finally { Stop-ViceMon $vm }
$rs = $rs[0] + 256 * $rs[1]
$wrong = 0
for ($y = 0; $y -lt 28; $y++) { for ($c = $rs; $c -lt $rs + 64; $c++) {
    $places = @($c -band 63); if (($c -band 63) -lt 40) { $places += ($c -band 63) + 64 }
    foreach ($p in $places) {
        if ($chars[$y * 104 + $p] -ne $want[$y * 100 + $c]) { $wrong++ }
        if ($cols[$y * 104 + $p] -ne $want[2800 + $y * 100 + $c]) { $wrong++ }
    }
} }
if (-not $wrong) { "PASS a 50 x 14 map is unpacked by the engine cell for cell, columns $rs-$($rs + 63) (build\editor-small.prg)" }
else { "FAIL the engine unpacked a 50 x 14 map with $wrong cells wrong (columns $rs-$($rs + 63))"; exit 1 }

# A long level (300 x 25 tiles): the engine keeps only 64 columns of it
# unpacked (stream.inc). Move the player along it and check the strips each
# time: the columns there must be the map's, and a coin taken must stay taken
# after the strips have moved away and back.
$lg = [regex]::Match($dom, '<pre id="long">([A-Za-z0-9+/=]+)</pre>')
$lgm = [regex]::Match($dom, '<pre id="longmap">([A-Za-z0-9+/=]+)</pre>')
$lgi = [regex]::Match($dom, '<pre id="longinfo">([^<]+)</pre>')
if (-not ($lg.Success -and $lgm.Success -and $lgi.Success)) { 'FAIL the test page made no long level'; exit 1 }
[IO.File]::WriteAllBytes("$root\build\editor-long.prg", [Convert]::FromBase64String($lg.Groups[1].Value))
# two level blocks like it for measure.ps1 -Level (the autopilot build plays
# them): build\measure-long.bin (48 flyers spread out) and build\measure-crowd.bin
# (16 of them on the right end's screen), and build\measure-crowdshoot.bin (the
# crowd with shooting on)
foreach ($m in 'long', 'crowd', 'crowdshoot') {
    $ll = [regex]::Match($dom, "<pre id=`"measure$m`">([A-Za-z0-9+/=]+)</pre>")
    if ($ll.Success) { [IO.File]::WriteAllBytes("$root\build\measure-$m.bin", [Convert]::FromBase64String($ll.Groups[1].Value)) }
    else { "FAIL the test page made no measure-$m level"; exit 1 }
}
# a game with a block made in the editor, for tests\pickups.ps1
$bg = [regex]::Match($dom, '<pre id="blocksgame">([A-Za-z0-9+/=]+)</pre>')
if ($bg.Success) { [IO.File]::WriteAllBytes("$root\build\editor-blocks.bin", [Convert]::FromBase64String($bg.Groups[1].Value)) }
else { 'FAIL the test page made no game with blocks'; exit 1 }
$want = [Convert]::FromBase64String($lgm.Groups[1].Value)
$info = $lgi.Groups[1].Value | ConvertFrom-Json
function Test-Strips($vm, [string]$what, [bool]$coinTaken) {
    $chars = Get-Mem $vm 0x8000 (50 * 104); $cols = Get-Mem $vm (256 * (Get-Mem $vm $lbl['colmap_hi'] 1)[0]) (50 * 104)
    $r = Get-Mem $vm $lbl['sm_rs'] 2; $rs = $r[0] + 256 * $r[1]
    $c = Get-Mem $vm $lbl['cx'] 2; $cx = $c[0] + 256 * $c[1]
    $wrong = 0
    for ($y = 0; $y -lt $info.h; $y++) { for ($m = $rs; $m -lt $rs + 64; $m++) {
        $wc = $want[$y * $info.w + $m]; $wo = $want[$info.w * $info.h + $y * $info.w + $m]
        if ($coinTaken -and ($m -band 0xfffe) -eq $info.coinCol -and ($y -band 0xfe) -eq $info.coinRow) { $wc = $info.coinChar; $wo = $info.coinColour }
        $pl = $m -band 63; $places = @($pl); if ($pl -lt 40) { $places += $pl + 64 }
        foreach ($p in $places) {
            if ($chars[$y * 104 + $p] -ne $wc) { $wrong++ }
            if ($cols[$y * 104 + $p] -ne $wo) { $wrong++ }
        }
    } }
    # the screen and the column after it are in the strips (at the right end of the map, the screen)
    $ok = $wrong -eq 0 -and $cx -ge $rs -and ($cx + 41 -le $rs + 64 -or ($rs + 64 -eq $info.w -and $cx + 40 -eq $info.w))
    $script:longNotes += "$what (screen at column $cx, strips $rs-$($rs + 63)$(if ($wrong) { ", $wrong cells wrong" }))"
    return $ok
}
# The enemies (48 flyers, each staying within 64 pixels of its start; 20 of
# them crowded at the right end): the ones in slots are listed as such, and
# frozen if away from the screen; none is gone; unless all 16 slots are in
# use, every enemy starting well inside the area around the screen has one.
# With -Full all 16 must be in use; back from the crowd, frozen ones there
# must have made way (evicted) for those near the screen.
function Test-Enemies($vm, [string]$what, [switch]$Full) {
    # (all read at one moment: the game runs on between separate reads)
    $st = Get-Mem $vm $lbl['e_state'] 16 -Hold; $ob = Get-Mem $vm $lbl['e_obj'] 16 -Hold
    $ac = Get-Mem $vm $lbl['e_act'] 16 -Hold
    $xl = Get-Mem $vm $lbl['e_xl'] 16 -Hold; $xh = Get-Mem $vm $lbl['e_xh'] 16 -Hold
    $os = Get-Mem $vm $lbl['ob_st'] 48 -Hold
    $a = Get-Mem $vm $lbl['act_lo'] 4 -Hold; Resume-Vice $vm
    $lo = $a[0] + 256 * $a[1]; $hi = $a[2] + 256 * $a[3]
    $bad = @(); $live = 0
    for ($i = 0; $i -lt 16; $i++) {
        if (-not $st[$i]) { continue }
        $live++; $x = $xl[$i] + 256 * $xh[$i]
        if ($os[$ob[$i]] -ne 1) { $bad += "slot $i holds enemy $($ob[$i]), listed as $($os[$ob[$i]])" }
        if (($x -lt $lo - 8 -or $x -ge $hi + 8) -and $ac[$i]) { $bad += "slot $i at x $x, outside $lo-$hi, not frozen" }
    }
    $inSlots = @($os | Where-Object { $_ -eq 1 }).Count
    if ($inSlots -ne $live) { $bad += "$inSlots listed in slots, $live slots used" }
    if ($Full -and $live -ne 16) { $bad += "not all 16 slots in use" }
    $waiting = 0
    for ($e = 0; $e -lt 48; $e++) {
        $x = $info.enemies[$e]
        if ($os[$e] -eq 2) { $bad += "enemy $e gone" }
        if ($x -ge $lo + 80 -and $x -lt $hi - 80 -and $os[$e] -ne 1) {
            if ($live -lt 16) { $bad += "enemy $e (x $x) has no slot" } else { $waiting++ }
        }
    }
    $more = $(if ($waiting) { " + $waiting waiting" } else { "" })
    $script:enemyNotes += "$what $live$more$(if ($bad) { ' (' + ($bad -join ', ') + ')' })"
    return -not $bad -and $live -gt 0
}
function Move-Player($vm, [int]$x) {
    Set-Mem $vm $lbl['px'] ([byte[]]@(($x -band 255), ($x -shr 8)))
    $last = -1                                    # until the camera stands still
    for ($i = 0; $i -lt 60; $i++) {
        Start-Sleep -Milliseconds 300
        $c = Get-Mem $vm $lbl['camx'] 2; $now = $c[0] + 256 * $c[1]
        if ($now -eq $last) { break }
        $last = $now
    }
}
$script:longNotes = @(); $script:enemyNotes = @()
$vm = Start-ViceMon "-warp -autostartprgmode 1 -autostart `"$root\build\editor-long.prg`"" 6516
try {
    Start-Sleep 4
    $ok = Test-Strips $vm 'at the start' $false
    $ok = (Test-Enemies $vm 'at the start') -and $ok
    # the right edge of the player in character column 255: the collision scans
    # once wrapped round there and never ended. The game must run on.
    Move-Player $vm (255 * 8 + 4 - 11)
    $t1 = (Get-Mem $vm $lbl['anim_tick'] 1)[0]; Start-Sleep -Milliseconds 300
    $runs = (Get-Mem $vm $lbl['anim_tick'] 1)[0] -ne $t1
    $ok = $runs -and $ok
    Move-Player $vm ($info.coinCol * 8 + 2)
    $ok = (Test-Strips $vm 'on the coin' $true) -and $ok
    $ok = (Test-Enemies $vm 'on the coin') -and $ok
    Move-Player $vm (($info.w - 4) * 8)
    $ok = (Test-Strips $vm 'at the right end' $false) -and $ok
    $ok = (Test-Enemies $vm 'at the right end' -Full) -and $ok
    Move-Player $vm (($info.coinCol - 30) * 8)
    $ok = (Test-Strips $vm 'back left of the coin' $true) -and $ok
    $ok = (Test-Enemies $vm 'back left') -and $ok
    $cn = (Get-Mem $vm $lbl['taken_n'] 1)[0]
    $ok = $ok -and $cn -eq 1
    Save-Shot $vm "$root\build\editor-long.png"
} finally { Stop-ViceMon $vm }
if ($ok -and $script:longNotes.Count -eq 4) { "PASS a long map (300 tiles) is unpacked around the camera as it moves, and a coin stays taken, and the game runs on with the player in column 255: $($script:longNotes -join '; '); enemies in slots: $($script:enemyNotes -join ', ') (build\editor-long.prg)" }
else { "FAIL a long map (game running in column 255: $runs): $($script:longNotes -join '; '); enemies: $($script:enemyNotes -join ', '), $cn coins remembered"; exit 1 }

# The title picture (made by the editor's code): the game file, packed, and on a
# cartridge and a disk with its bitmap a file of its own, must show it when it loads (the bitmap and screen in VIC bank 2,
# the title song playing), and fire must go on to the title with the song still on.
$pg = [regex]::Match($dom, '<pre id="picgame">([A-Za-z0-9+/=]+)</pre>')
$pp = [regex]::Match($dom, '<pre id="picpacked">([A-Za-z0-9+/=]+)</pre>')
$pc = [regex]::Match($dom, '<pre id="piccrt">([A-Za-z0-9+/=]+)</pre>')
$pd = [regex]::Match($dom, '<pre id="picdisk">([A-Za-z0-9+/=]+)</pre>')
$pw = [regex]::Match($dom, '<pre id="picture">([A-Za-z0-9+/=]+)</pre>')
if (-not ($pg.Success -and $pp.Success -and $pc.Success -and $pd.Success -and $pw.Success)) { 'FAIL the test page made no game with a title picture'; exit 1 }
[IO.File]::WriteAllBytes("$root\build\editor-picture.prg", [Convert]::FromBase64String($pg.Groups[1].Value))
[IO.File]::WriteAllBytes("$root\build\editor-picture-packed.prg", [Convert]::FromBase64String($pp.Groups[1].Value))
[IO.File]::WriteAllBytes("$root\build\editor-picture.crt", [Convert]::FromBase64String($pc.Groups[1].Value))
[IO.File]::WriteAllBytes("$root\build\editor-picture.d64", [Convert]::FromBase64String($pd.Groups[1].Value))
$pic = [Convert]::FromBase64String($pw.Groups[1].Value)
$pv = @{}                                                         # the viewer's labels (src\picview.s)
foreach ($l in Get-Content "$root\build\picview.lbl") { $q = $l.Split(' '); if ($q.Count -ge 3) { $pv[$q[2].TrimStart('.')] = [Convert]::ToInt32($q[1], 16) } }
$picNotes = @()
foreach ($run in @(@('the game file', "-autostartprgmode 1 -autostart `"$root\build\editor-picture.prg`""),
                   @('packed', "-autostartprgmode 1 -autostart `"$root\build\editor-picture-packed.prg`""),
                   @('on a cartridge', "-cartcrt `"$root\build\editor-picture.crt`""),
                   @('on a disk', "+drive8truedrive -trapdevice8 -busdevice8 -autostart `"$root\build\editor-picture.d64`""))) {
    $vm = Start-ViceMon $run[1] 6513
    try {
        if (-not (Stop-At $vm $pv['pv_fire'] 60)) { "FAIL $($run[0]): the title picture never showed"; exit 1 }
        $bm = Get-Mem $vm 0xa000 8000 -Hold; $sc = Get-Mem $vm 0x8c00 1000 -Hold
        $cr = Get-Mem $vm 0xd800 1000 -Hold; $vic = Get-Mem $vm 0xd011 8 -Hold; $bank = (Get-Mem $vm 0xdd00 1 -Hold)[0] -band 3
        $on = (Get-Mem $vm 0x7e0e 1 -Hold)[0]; $bgc = (Get-Mem $vm 0xd021 1 -Hold)[0] -band 15
        $crOk = $true; for ($i = 0; $i -lt 1000; $i++) { if (($cr[$i] -band 15) -ne $pic[9000 + $i]) { $crOk = $false; break } }
        $shown = [Convert]::ToBase64String($bm) -eq [Convert]::ToBase64String([byte[]]$pic[0..7999]) -and
            [Convert]::ToBase64String($sc) -eq [Convert]::ToBase64String([byte[]]$pic[8000..8999]) -and $crOk -and
            ($vic[0] -band 0x7f) -eq 0x3b -and ($vic[5] -band 0x10) -and ($vic[7] -band 0xfe) -eq 0x38 -and $bank -eq 1 -and $bgc -eq $pic[10000]
        if (-not $shown) { "FAIL $($run[0]): the title picture is not shown as it should be (d011 $($vic[0]), d016 $($vic[5]), d018 $($vic[7]), bank bits $bank)"; exit 1 }
        if (-not $on) { "FAIL $($run[0]): the title song does not play with the picture"; exit 1 }
        Resume-Vice $vm
        if ($run[0] -eq 'the game file') { Start-Sleep -Milliseconds 500; Save-Shot $vm "$root\build\editor-picture.png" }
        Send-Input $vm $pv['pv_fire'] $pv['in'] 0
        Send-Input $vm $pv['pv_fire'] $pv['in'] 0x10
        Resume-Vice $vm
        if (-not (Wait-Mem $vm $lbl['gstate'] 1 10)) { "FAIL $($run[0]): fire on the picture does not go on to the title"; exit 1 }
        Start-Sleep -Milliseconds 500
        $on = (Get-Mem $vm $lbl['m_on'] 1)[0]
        if (-not $on) { "FAIL $($run[0]): the song stops when the title comes"; exit 1 }
        if ($run[0] -eq 'the game file') { Save-Shot $vm "$root\build\editor-picture-title.png" }
        $picNotes += $run[0]
    } finally { Stop-ViceMon $vm }
}
"PASS a title picture shows when the game loads, with the title song, and fire goes on to the title: $($picNotes -join ', ') (build\editor-picture.prg, screenshots build\editor-picture.png and editor-picture-title.png)"

# The packed game: stop VICE where the 6502 unpacker has finished (label done),
# save the memory it unpacked to, and compare it with the game itself.
$pk = [regex]::Match($dom, '<pre id="packed">([A-Za-z0-9+/=]+)</pre>')
if (-not $pk.Success) { 'FAIL the test page made no packed game'; exit 1 }
$packedPrg = "$root\build\editor-packed.prg"
[IO.File]::WriteAllBytes($packedPrg, [Convert]::FromBase64String($pk.Groups[1].Value))
$done = [Convert]::ToInt32(((Get-Content "$root\build\unpack.lbl") -match '\.done$' -split ' ')[1], 16)
$edited = [IO.File]::ReadAllBytes("$root\build\editor-edited.prg")
$end = 0x0801 + $edited.Length - 3
$dump = "$root\build\unpack-test.bin"
Remove-Item $dump -ErrorAction SilentlyContinue

# Runs a game (or disk) in VICE until the CPU reaches $addr; returns the cycles since power-on,
# after running the monitor command $then there (if given).
function Stop-At($file, [int]$addr, $then, $extra = '-autostartprgmode 1') {
    $v = Start-Process "$viceBin\x64sc.exe" -PassThru -WindowStyle Minimized -ArgumentList (
        "-default -sounddev dummy -warp $extra -autostart `"$file`" -remotemonitor -remotemonitoraddress ip4://127.0.0.1:6512")
    try {
        $c = $null
        for ($i = 0; $i -lt 100 -and -not $c; $i++) {
            try { $c = New-Object Net.Sockets.TcpClient('127.0.0.1', 6512) } catch { Start-Sleep -Milliseconds 100 }
        }
        if (-not $c) { return 0 }
        $s = $c.GetStream(); $w = New-Object IO.StreamWriter($s); $w.AutoFlush = $true; $buf = New-Object byte[] 8192
        $w.WriteLine(('break exec {0:x4}' -f $addr))
        $said = ''
        for ($i = 0; $i -lt 50 -and $said -notmatch 'BREAK:[^\n]*\n\(C:\$'; $i++) {   # wait for its answer: VICE drops commands sent too early
            Start-Sleep -Milliseconds 100
            while ($s.DataAvailable) { $n = $s.Read($buf, 0, $buf.Length); $said += [Text.Encoding]::ASCII.GetString($buf, 0, $n) }
        }
        Start-Sleep -Milliseconds 300
        $w.WriteLine('x')
        for ($i = 0; $i -lt 600 -and $said -notmatch '\(Stop on\s+exec[^\n]*\n[^\n]*\s(\d+)\s*\r?\n'; $i++) {
            Start-Sleep -Milliseconds 100
            while ($s.DataAvailable) { $n = $s.Read($buf, 0, $buf.Length); $said += [Text.Encoding]::ASCII.GetString($buf, 0, $n) }
        }
        $script:monSaid = $said
        $cycles = if ($said -match '\(Stop on\s+exec[^\n]*\n[^\n]*\s(\d+)\s*\r?\n') { [long]$Matches[1] } else { 0 }
        if ($then -and $cycles) { $w.WriteLine($then); Start-Sleep -Milliseconds 800 }
        $c.Close()
        return $cycles
    } finally {
        # wait until it has gone: the next VICE needs the monitor port
        Stop-Process -Id $v.Id -ErrorAction SilentlyContinue
        $v.WaitForExit(10000) | Out-Null
    }
}

$cycles = Stop-At $packedPrg $done ('bsave "{0}" 0 0801 {1:x4}' -f ($dump -replace '\\', '/'), $end)
$got = if (Test-Path $dump) { [IO.File]::ReadAllBytes($dump) } else { @() }
$want = $edited[2..($edited.Length - 1)]
if ($got.Length -eq $want.Length -and [Convert]::ToBase64String($got) -eq [Convert]::ToBase64String([byte[]]$want)) {
    "PASS the 6502 unpacker restores the game in C64 memory, byte for byte ($($edited.Length) -> $((Get-Item $packedPrg).Length) bytes, build\editor-packed.prg)"
} else { "FAIL the unpacked memory differs from the game ($($got.Length) bytes saved, stopped at cycle $cycles). The monitor said: $script:monSaid"; exit 1 }

# Loading from a 1541 (emulated, no fast loader): cycles from power-on until the game starts.
$pd = [regex]::Match($dom, '<pre id="packeddisk">([A-Za-z0-9+/=]+)</pre>')
[IO.File]::WriteAllBytes("$root\build\editor-packed.d64", [Convert]::FromBase64String($pd.Groups[1].Value))
$plain = Stop-At $disk 0x080d $null '-drive8truedrive'
$packed = Stop-At "$root\build\editor-packed.d64" $done $null '-drive8truedrive'
if ($plain -and $packed -and $packed -lt $plain) {
    'PASS from a 1541 the packed game starts sooner: {0:n1} s instead of {1:n1} s (build\editor-packed.d64)' -f ($packed / 985248), ($plain / 985248)
} else { "FAIL loading times from disk: packed $packed cycles, unpacked $plain"; exit 1 }

# The editor page itself: every script must run, so the overview gets filled in.
$editor = 'file:///' + ("$root\editor\index.html" -replace '\\', '/')
$page = & $edge --headless=new --disable-gpu --no-first-run --user-data-dir="$profile" `
    --allow-file-access-from-files --virtual-time-budget=3000 --dump-dom $editor 2>$null | Out-String
if ($page -match 'Map size' -and $page -match 'id="palette"[^>]*><button') { 'PASS the editor page loads (all its scripts ran)' }
else { 'FAIL the editor page did not finish loading (a script error?)'; exit 1 }
