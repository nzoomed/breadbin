# Builds Sundown Gulch from its sources (art.js and the level files) with the
# editor's own code, in headless Microsoft Edge:
#   games\sundown-gulch\sundown-gulch.c64proj   the project: open it in the editor
#   build\sundown-gulch\sundown-gulch.prg        the game file (level 1 only)
#   build\sundown-gulch\sundown-gulch.d64        the disk, with every level
#   build\sundown-gulch\map.png, sheet.png       pictures of the maps, the tiles and sprites
#   games\sundown-gulch\make.bat        (or: powershell -ExecutionPolicy Bypass -File make.ps1)
#   games\sundown-gulch\make.bat -Run   then play the disk in VICE
param([switch]$Run)
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$root = Split-Path (Split-Path $here)
if (-not (Test-Path "$root\editor\generated\engine.js")) {
    & "$root\build.ps1"                       # (a fresh clone: build the engine first)
    if ($LASTEXITCODE) { exit 1 }
}
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
          "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { Write-Host 'Microsoft Edge not found'; exit 1 }

$profile = Join-Path $env:TEMP 'c64-editor-make-profile'
$page = 'file:///' + ("$here\make.html" -replace '\\', '/')
$ErrorActionPreference = 'Continue'           # (Edge logs harmless messages to stderr)
$dom = & $edge --headless=new --disable-gpu --no-first-run --user-data-dir="$profile" `
    --allow-file-access-from-files --virtual-time-budget=10000 --dump-dom $page 2>$null | Out-String
$ErrorActionPreference = 'Stop'

function Get-Pre([string]$id) {
    $m = [regex]::Match($dom, "<pre id=`"$id`">([\s\S]*?)</pre>")
    if ($m.Success) { return [Net.WebUtility]::HtmlDecode($m.Groups[1].Value) } else { return '' }
}
$text = Get-Pre 'out'
if (-not $text.Trim()) { Write-Host 'The make page produced nothing (a script error?)'; exit 1 }
$text
if ($text -notmatch '(?m)^OK$') { exit 1 }

$out = Join-Path $root 'build\sundown-gulch'
New-Item -ItemType Directory -Force $out | Out-Null
$utf8 = New-Object Text.UTF8Encoding($false)
[IO.File]::WriteAllText("$here\sundown-gulch.c64proj", ((Get-Pre 'project') -replace "`r?`n", "`r`n"), $utf8)
[IO.File]::WriteAllBytes("$out\sundown-gulch.prg", [Convert]::FromBase64String((Get-Pre 'game')))
[IO.File]::WriteAllBytes("$out\sundown-gulch.d64", [Convert]::FromBase64String((Get-Pre 'disk')))
[IO.File]::WriteAllBytes("$out\map.png", [Convert]::FromBase64String((Get-Pre 'mappng')))
[IO.File]::WriteAllBytes("$out\sheet.png", [Convert]::FromBase64String((Get-Pre 'sheetpng')))
'Wrote games\sundown-gulch\sundown-gulch.c64proj and build\sundown-gulch\ (sundown-gulch.prg, .d64, map.png, sheet.png)'

if ($Run) {
    $vice = Get-ChildItem "$root\tools\vice" -Recurse -Filter x64sc.exe | Select-Object -First 1
    if (-not $vice) { Write-Host 'VICE not found in tools\vice'; exit 1 }
    Start-Process $vice.FullName -ArgumentList @('-autostart', "`"$out\sundown-gulch.d64`"")
}
