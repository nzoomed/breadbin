# Test the editor helper (editor\helper.ps1): it must refuse requests without the
# key, from other sites or under another host name, serve only the editor's files,
# and run a game sent to it in VICE (checked with a screenshot).
#   .\tests\helper.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$port = 6471
$state = Join-Path $env:TEMP 'c64-editor-helper-test'
$shot = Join-Path $root 'build\helper-test.png'
Remove-Item $state -Recurse -ErrorAction SilentlyContinue
Remove-Item $shot -ErrorAction SilentlyContinue
if (-not (Test-Path "$root\build\engine.prg")) { & "$root\build.ps1" | Out-Null }

$helper = Start-Process powershell -PassThru -WindowStyle Hidden -ArgumentList @(
    '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$root\editor\helper.ps1`"", '-Port', $port, '-NoBrowser',
    '-StateDir', "`"$state`"", '-ViceArgs', "`"-default -sounddev dummy -warp -limitcycles 70000000 -exitscreenshot $shot`"")

$fails = 0
function Check($ok, $what) {
    if ($ok) { Write-Host "PASS $what" } else { Write-Host "FAIL $what"; $script:fails++ }
}
# One request; returns @{ code; text; bytes }
function Ask($method, $path, $headers = @{}, [byte[]]$body = $null) {
    $r = [Net.HttpWebRequest]::Create("http://localhost:$port$path")
    $r.Method = $method
    $r.Timeout = 20000
    foreach ($h in $headers.Keys) {
        if ($h -eq 'Host') { $r.Host = $headers[$h] } else { $r.Headers.Add($h, $headers[$h]) }
    }
    if ($body) { $r.ContentType = 'application/octet-stream'; $s = $r.GetRequestStream(); $s.Write($body, 0, $body.Length); $s.Close() }
    try { $res = $r.GetResponse() } catch [Net.WebException] { $res = $_.Exception.Response; if (-not $res) { throw } }
    $ms = New-Object IO.MemoryStream
    $res.GetResponseStream().CopyTo($ms); $res.Close()
    $b = $ms.ToArray()
    return @{ code = [int]$res.StatusCode; bytes = $b; text = [Text.Encoding]::UTF8.GetString($b) }
}

try {
    # wait for it to start and note its key
    for ($i = 0; $i -lt 100 -and -not (Test-Path "$state\helper.json"); $i++) { Start-Sleep -Milliseconds 100 }
    $key = (Get-Content "$state\helper.json" -Raw | ConvertFrom-Json).key
    Check ($key -match '^[0-9a-f]{32}$') 'the helper started and noted a random key'
    $k = @{ 'X-Editor-Key' = $key }

    $r = Ask GET '/'
    Check ($r.code -eq 200 -and $r.text -match 'vicelink\.js') 'serves the editor page'
    Check ((Ask GET '/js/app.js').code -eq 200) 'serves the editor scripts'
    Check ((Ask GET '/helper.ps1').code -eq 404) 'does not serve its own script'
    Check ((Ask GET '/%2e%2e/build.ps1').code -ge 400) 'does not serve files outside editor\ (..)'
    Check ((Ask GET '/..%5cREADME.md').code -ge 400) 'does not serve files outside editor\ (..\)'
    Check ((Ask GET '/' @{ Host = "evil.example:$port" }).code -ge 400) 'refuses another host name (DNS rebinding)'

    Check ((Ask GET '/helper/status').code -eq 403) 'refuses a request without the key'
    Check ((Ask GET '/helper/status' @{ 'X-Editor-Key' = ('0' * 32) }).code -eq 403) 'refuses a wrong key'
    Check ((Ask GET '/helper/status' @{ 'X-Editor-Key' = $key; Origin = 'https://evil.example' }).code -eq 403) 'refuses another site, even with the key'
    $r = Ask GET '/helper/status' $k
    Check ($r.code -eq 200 -and $r.text -match '"vice":"x64sc.exe"') "finds VICE ($($r.text))"
    Check ((Ask POST '/helper/play' $k ([byte[]](1, 2, 3, 4))).code -eq 400) 'refuses something that is not a game'

    # a second start finds the running one instead of starting again
    $out = & powershell -NoProfile -ExecutionPolicy Bypass -File "$root\editor\helper.ps1" -Port $port -NoBrowser -StateDir $state
    Check ($LASTEXITCODE -eq 0 -and "$out" -match 'already running') 'a second start opens the running editor'

    # play the test game; VICE runs it in warp for 70 million cycles, saves the screen and quits
    $game = [IO.File]::ReadAllBytes("$root\build\engine.prg")
    $r = Ask POST '/helper/play' (@{ 'X-Editor-Key' = $key; Origin = "http://localhost:$port" }) $game
    Check ($r.code -eq 200 -and $r.text -match '"ok":true') "accepts a game from the editor ($($r.text))"
    $sent = [IO.File]::ReadAllBytes("$root\build\play\game.prg")
    Check ([Convert]::ToBase64String($sent) -eq [Convert]::ToBase64String($game)) 'build\play\game.prg is the game, byte for byte'
    for ($i = 0; $i -lt 600 -and -not (Test-Path $shot); $i++) { Start-Sleep -Milliseconds 100 }
    Start-Sleep -Milliseconds 500
    $ok = Test-Path $shot
    if ($ok) {
        Add-Type -AssemblyName System.Drawing
        $bmp = New-Object Drawing.Bitmap $shot
        $cols = @{}
        for ($y = 0; $y -lt $bmp.Height; $y += 4) { for ($x = 0; $x -lt $bmp.Width; $x += 4) { $cols[$bmp.GetPixel($x, $y).ToArgb()] = 1 } }
        $bmp.Dispose()
        $ok = $cols.Count -ge 6
    }
    Check $ok "VICE ran the game (screenshot build\helper-test.png$(if ($cols) { ', ' + $cols.Count + ' colours' }))"

    # a game of several levels comes as a disk image (made by tests\editor_roundtrip.ps1)
    Check ((Ask POST '/helper/play' $k (New-Object byte[] 174848)).code -eq 400) 'refuses a disk-sized file that is not a disk'
    $d64 = "$root\build\editor-test.d64"
    if (Test-Path $d64) {
        $disk = [IO.File]::ReadAllBytes($d64)
        $r = Ask POST '/helper/play' $k $disk
        Check ($r.code -eq 200 -and $r.text -match '"ok":true') "accepts a disk image ($($r.text))"
        $sent = [IO.File]::ReadAllBytes("$root\build\play\game.d64")
        Check ([Convert]::ToBase64String($sent) -eq [Convert]::ToBase64String($disk)) 'build\play\game.d64 is the disk, byte for byte'
    } else { Write-Host 'skip  the disk image checks: run tests\editor_roundtrip.ps1 first' }

    # Listen: a tune goes to VICE's SID player
    Check ((Ask POST '/helper/listen' $k ([byte[]](1..200 | ForEach-Object { 0 }))).code -eq 400) 'refuses something that is not a tune'
    $sid = [IO.File]::ReadAllBytes("$root\build\test-tune.sid")
    $r = Ask POST '/helper/listen' $k $sid
    Check ($r.code -eq 200 -and $r.text -match '"ok":true') "accepts a tune ($($r.text))"
    $sent = [IO.File]::ReadAllBytes("$root\build\play\tune.sid")
    Check ([Convert]::ToBase64String($sent) -eq [Convert]::ToBase64String($sid)) 'build\play\tune.sid is the tune, byte for byte'
} finally {
    Stop-Process -Id $helper.Id -ErrorAction SilentlyContinue
}
if ($fails) { Write-Host "$fails FAILED"; exit 1 }
Write-Host 'ALL PASSED'
