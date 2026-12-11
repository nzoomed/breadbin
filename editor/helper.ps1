# helper.ps1 - runs the Breadbin editor so that its Play button can start VICE.
# Started by editor.bat (double-click it). It serves the editor\ folder at
# http://localhost:6464/ to this PC only, opens it in the browser, and runs the
# games the editor sends it in VICE. Close the window to stop it.
#
# Safety: it answers only connections from this PC, asks the browser for a
# random key that only the editor page it opened knows, and writes one file
# (build\play\game.prg, or game.d64 for a game of several levels, or tune.sid to
# listen to the game's music in VSID). Nothing else on the PC can be read or
# changed through it.
#
#   -Port n        another port (if 6464 is taken)
#   -NoBrowser     don't open the browser (tests)
#   -StateDir dir  where it notes its port and key (default: %LOCALAPPDATA%\c64-level-editor)
#   -ViceArgs "..." extra arguments for VICE (tests)
param([int]$Port = 6464, [switch]$NoBrowser, [string]$StateDir = (Join-Path $env:LOCALAPPDATA 'c64-level-editor'),
      [string]$ViceArgs = '')
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot                      # the project folder
$web = $PSScriptRoot                                 # editor\, what is served
$playDir = Join-Path $root 'build\play'
$stateFile = Join-Path $StateDir 'helper.json'
$base = "http://localhost:$Port/"

# Already running? Then open the editor of that one instead.
function Open-Editor($url) { if (-not $NoBrowser) { Start-Process $url } }
if (Test-Path $stateFile) {
    try {
        $old = Get-Content $stateFile -Raw | ConvertFrom-Json
        $wc = New-Object Net.WebClient
        $wc.Headers.Add('X-Editor-Key', $old.key)
        $null = $wc.DownloadString("http://localhost:$($old.port)/helper/status")   # throws unless it answers
        Write-Host "The editor is already running (http://localhost:$($old.port)/): opening it again."
        Open-Editor ("http://localhost:{0}/#key={1}" -f $old.port, $old.key)
        exit 0
    } catch { }
}

# The engine and example level come from a build; make them if they are missing.
if (-not (Test-Path (Join-Path $web 'generated\engine.js')) -or -not (Test-Path (Join-Path $web 'generated\unpack.js'))) {
    Write-Host 'Building the engine first (editor\generated is missing or out of date)...'
    & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'build.ps1')
}

function Find-Vice {
    $local = Get-ChildItem (Join-Path $root 'tools\vice') -Recurse -Filter x64sc.exe -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($local) { return $local.FullName }
    $cmd = Get-Command x64sc -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    foreach ($dir in @($env:ProgramFiles, ${env:ProgramFiles(x86)}, (Join-Path $env:LOCALAPPDATA 'Programs'), 'C:\')) {
        if (-not $dir) { continue }
        $hit = Get-ChildItem $dir -Directory -Filter '*VICE*' -ErrorAction SilentlyContinue | ForEach-Object {
            Get-ChildItem $_.FullName -Recurse -Depth 2 -Filter x64sc.exe -ErrorAction SilentlyContinue } | Select-Object -First 1
        if ($hit) { return $hit.FullName }
    }
    return $null
}

$rnd = New-Object byte[] 16
(New-Object Security.Cryptography.RNGCryptoServiceProvider).GetBytes($rnd)
$key = -join ($rnd | ForEach-Object { '{0:x2}' -f $_ })
$listener = New-Object Net.HttpListener
$listener.Prefixes.Add($base)
try { $listener.Start() }
catch {
    Write-Host "Port $Port is in use by another program. Start the editor on another port:"
    Write-Host "  editor.bat -Port 6465"
    exit 1
}
New-Item -ItemType Directory -Force $StateDir | Out-Null
@{ port = $Port; key = $key; pid = $PID } | ConvertTo-Json | Set-Content $stateFile -Encoding ASCII

$types = @{ '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.css' = 'text/css; charset=utf-8';
            '.png' = 'image/png'; '.svg' = 'image/svg+xml'; '.json' = 'application/json' }
$script:vice = $null

function Send($res, [int]$code, [byte[]]$bytes, [string]$type) {
    $res.StatusCode = $code
    $res.ContentType = $type
    $res.Headers.Add('Cache-Control', 'no-store')
    $res.Headers.Add('X-Content-Type-Options', 'nosniff')
    $res.ContentLength64 = $bytes.Length
    if ($bytes.Length) { $res.OutputStream.Write($bytes, 0, $bytes.Length) }
}
function Send-Json($res, [int]$code, $obj) {
    Send $res $code ([Text.Encoding]::UTF8.GetBytes(($obj | ConvertTo-Json -Compress))) 'application/json'
}

# Start the game in VICE, closing the VICE this helper started last time.
# disk: the game is a disk image (a game of several levels, which loads them from it)
function Start-Game([byte[]]$prg, [bool]$disk) {
    $vicePath = Find-Vice
    if (-not $vicePath) { return @{ ok = $false; error = 'VICE was not found. Install VICE (vice-emu.sourceforge.io) or put it in the tools\vice folder.' } }
    New-Item -ItemType Directory -Force $playDir | Out-Null
    $file = Join-Path $playDir $(if ($disk) { 'game.d64' } else { 'game.prg' })
    if ($script:vice -and -not $script:vice.HasExited) {
        $script:vice.Kill(); $script:vice.WaitForExit(3000) | Out-Null
    }
    [IO.File]::WriteAllBytes($file, $prg)
    # put the game straight into memory (no disk drive to wait for), warp through the start-up,
    # no random start delay: the game shows about 3.5 s after Play
    $argList = "-autostartprgmode 1 -autostart-warp +autostart-delay-random -autostart `"$file`" $ViceArgs"
    # a disk: VICE's fast virtual drive (the levels load in a moment, not 10 s each as on a 1541)
    if ($disk) { $argList = "+drive8truedrive -trapdevice8 -busdevice8 $argList" }
    $script:vice = Start-Process $vicePath -PassThru -ArgumentList $argList
    return @{ ok = $true; vice = [IO.Path]::GetFileName($vicePath); bytes = $prg.Length }
}

# Play a tune (a .sid file) in VSID, VICE's tune player, next to x64sc. One VICE
# at a time: it replaces a game or tune started before.
function Start-Tune([byte[]]$sid) {
    $vicePath = Find-Vice
    $vsid = if ($vicePath) { Join-Path (Split-Path $vicePath) 'vsid.exe' }
    if (-not $vsid -or -not (Test-Path $vsid)) { return @{ ok = $false; error = 'VSID (VICE''s tune player) was not found next to x64sc.' } }
    New-Item -ItemType Directory -Force $playDir | Out-Null
    $file = Join-Path $playDir 'tune.sid'
    if ($script:vice -and -not $script:vice.HasExited) {
        $script:vice.Kill(); $script:vice.WaitForExit(3000) | Out-Null
    }
    [IO.File]::WriteAllBytes($file, $sid)
    $script:vice = Start-Process $vsid -PassThru -ArgumentList "-pal $ViceArgs `"$file`""
    return @{ ok = $true; vice = 'vsid.exe'; bytes = $sid.Length }
}

function Handle($ctx) {
    $req = $ctx.Request; $res = $ctx.Response
    # Only this PC, and only under our own name (stops DNS rebinding).
    if (-not $req.IsLocal -or ($req.Headers['Host'] -ne "localhost:$Port")) { Send $res 403 @() 'text/plain'; return }
    $path = $req.Url.AbsolutePath

    if ($path.StartsWith('/helper/')) {
        $origin = $req.Headers['Origin']
        if (($origin -and $origin -ne "http://localhost:$Port") -or $req.Headers['X-Editor-Key'] -ne $key) {
            Write-Host "Refused $($req.HttpMethod) $path (wrong key or another site)"
            Send-Json $res 403 @{ ok = $false; error = 'refused' }; return
        }
        if ($path -eq '/helper/status' -and $req.HttpMethod -eq 'GET') {
            $v = Find-Vice
            Send-Json $res 200 @{ ok = $true; vice = $(if ($v) { [IO.Path]::GetFileName($v) } else { $null }) }; return
        }
        if ($path -eq '/helper/play' -and $req.HttpMethod -eq 'POST') {
            $len = $req.ContentLength64
            $disk = $len -eq 174848                          # a 1541 disk image (.d64)
            if ($len -lt 3 -or ($len -gt 65536 -and -not $disk)) { Send-Json $res 400 @{ ok = $false; error = 'not a game file' }; return }
            $prg = New-Object byte[] $len
            $got = 0
            while ($got -lt $len) { $n = $req.InputStream.Read($prg, $got, $len - $got); if ($n -le 0) { break }; $got += $n }
            $ok = $got -eq $len -and $(if ($disk) { $prg[0x16500] -eq 18 -and $prg[0x16502] -eq 0x41 } else { $prg[0] -eq 0x01 -and $prg[1] -eq 0x08 })
            if (-not $ok) { Send-Json $res 400 @{ ok = $false; error = 'not a game file' }; return }
            $r = Start-Game $prg $disk
            Write-Host $(if ($r.ok) { "Playing ($len bytes) in $($r.vice)" } else { $r.error })
            Send-Json $res 200 $r; return
        }
        if ($path -eq '/helper/listen' -and $req.HttpMethod -eq 'POST') {
            $len = $req.ContentLength64
            if ($len -lt 0x7e -or $len -gt 65536) { Send-Json $res 400 @{ ok = $false; error = 'not a tune' }; return }
            $sid = New-Object byte[] $len
            $got = 0
            while ($got -lt $len) { $n = $req.InputStream.Read($sid, $got, $len - $got); if ($n -le 0) { break }; $got += $n }
            if ($got -ne $len -or [Text.Encoding]::ASCII.GetString($sid, 0, 4) -ne 'PSID') { Send-Json $res 400 @{ ok = $false; error = 'not a tune' }; return }
            $r = Start-Tune $sid
            Write-Host $(if ($r.ok) { "Playing a tune ($len bytes) in VSID" } else { $r.error })
            Send-Json $res 200 $r; return
        }
        Send-Json $res 404 @{ ok = $false; error = 'unknown' }; return
    }

    # The editor's own files, nothing outside editor\.
    if ($req.HttpMethod -ne 'GET' -and $req.HttpMethod -ne 'HEAD') { Send $res 405 @() 'text/plain'; return }
    $rel = [Uri]::UnescapeDataString($path.TrimStart('/'))
    if ($rel -eq '') { $rel = 'index.html' }
    $file = [IO.Path]::GetFullPath((Join-Path $web $rel))
    if (-not $file.StartsWith($web + '\', [StringComparison]::OrdinalIgnoreCase) -or $rel -match '(^|[\\/])\.' -or
        -not $types.ContainsKey([IO.Path]::GetExtension($file).ToLower()) -or -not (Test-Path $file -PathType Leaf)) {
        Send $res 404 ([Text.Encoding]::UTF8.GetBytes('Not found')) 'text/plain'; return
    }
    $bytes = if ($req.HttpMethod -eq 'HEAD') { @() } else { [IO.File]::ReadAllBytes($file) }
    Send $res 200 $bytes $types[[IO.Path]::GetExtension($file).ToLower()]
}

Write-Host "Breadbin, the C64 game editor: $base"
Write-Host 'Keep this window open while you use the editor; close it to stop.'
Open-Editor ($base + '#key=' + $key)
try {
    while ($listener.IsListening) {
        $wait = $listener.BeginGetContext($null, $null)
        while (-not $wait.AsyncWaitHandle.WaitOne(500)) { }     # lets Ctrl+C through
        $ctx = $listener.EndGetContext($wait)
        try { Handle $ctx } catch { Write-Host "Error: $_"; try { $ctx.Response.StatusCode = 500 } catch { } }
        finally { try { $ctx.Response.Close() } catch { } }
    }
} finally {
    $listener.Stop()
    Remove-Item $stateFile -ErrorAction SilentlyContinue
}
