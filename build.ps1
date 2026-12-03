# Build the engine into build\engine.prg
#   .\build.ps1          normal build
#   .\build.ps1 -Debug   border colours show CPU time per frame
#   .\build.ps1 -Auto    camera follows a test path instead of the joystick
#   .\build.ps1 -Run     build, then start it in VICE
param([switch]$Debug, [switch]$Auto, [switch]$Run)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot

function Find-Tool($name, $localDir) {
    $local = Get-ChildItem -Path (Join-Path $root $localDir) -Recurse -Filter "$name.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($local) { return $local.FullName }
    $cmd = Get-Command $name -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    throw "$name not found (looked in tools\$localDir and PATH)"
}

$ca65 = Find-Tool 'ca65' 'tools\cc65'
$ld65 = Find-Tool 'ld65' 'tools\cc65'
$out  = Join-Path $root 'build'
New-Item -ItemType Directory -Force $out | Out-Null

$defs = @()
if ($Debug) { $defs += @('-D', 'DEBUG') }
if ($Auto)  { $defs += @('-D', 'AUTOPILOT') }

& $ca65 -g @defs -I (Join-Path $root 'src') -o "$out\main.o"  (Join-Path $root 'src\main.s')
if ($LASTEXITCODE) { exit 1 }
& $ca65 -I (Join-Path $root 'src') -o "$out\level.o" (Join-Path $root 'src\level.s')
if ($LASTEXITCODE) { exit 1 }
& $ld65 -C (Join-Path $root 'c64.cfg') -m "$out\engine.map" -Ln "$out\engine.lbl" -o "$out\engine.prg" "$out\main.o" "$out\level.o"
if ($LASTEXITCODE) { exit 1 }

$size = (Get-Item "$out\engine.prg").Length
Write-Host "Built build\engine.prg ($size bytes)"

if ($Run) {
    $vice = Find-Tool 'x64sc' 'tools\vice'
    Start-Process $vice -ArgumentList @('-autostart', "`"$out\engine.prg`"", '-moncommands', "`"$out\engine.lbl`"")
}
