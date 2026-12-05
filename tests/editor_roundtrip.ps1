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
if ($text -notmatch 'ALL PASSED') { exit 1 }
