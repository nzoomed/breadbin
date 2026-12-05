# Test the editor's level code in headless Edge: importing the test level and
# exporting it again must give the same bytes as the assembler build.
#   .\tests\editor_roundtrip.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
& "$root\build.ps1"
if ($LASTEXITCODE) { exit 1 }

# the assembler-built game, for comparison
$game = [IO.File]::ReadAllBytes("$root\build\engine.prg")
[IO.File]::WriteAllText("$root\build\test-game.js",
    "window.TEST_GAME_B64 = '" + [Convert]::ToBase64String($game) + "';`n")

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

$shot = "$root\build\editor-test-disk.png"
Remove-Item $shot -ErrorAction SilentlyContinue
$v = Start-Process "$viceBin\x64sc.exe" -PassThru -WindowStyle Minimized -ArgumentList (
    "-default -sounddev dummy -warp -drive8truedrive -autostart `"$disk`" -limitcycles 60000000 -exitscreenshot `"$shot`"")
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

# The editor page itself: every script must run, so the overview gets filled in.
$editor = 'file:///' + ("$root\editor\index.html" -replace '\\', '/')
$page = & $edge --headless=new --disable-gpu --no-first-run --user-data-dir="$profile" `
    --allow-file-access-from-files --virtual-time-budget=3000 --dump-dom $editor 2>$null | Out-String
if ($page -match 'Map size' -and $page -match 'id="palette"[^>]*><button') { 'PASS the editor page loads (all its scripts ran)' }
else { 'FAIL the editor page did not finish loading (a script error?)'; exit 1 }
