# Build the colour-mix test screen into build\colourmix.prg
#   .\tests\colourmix.ps1          build
#   .\tests\colourmix.ps1 -Run     build, then start it in VICE
param([switch]$Run)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$ca65 = Get-ChildItem "$root\tools\cc65" -Recurse -Filter ca65.exe | Select-Object -First 1
$ld65 = Get-ChildItem "$root\tools\cc65" -Recurse -Filter ld65.exe | Select-Object -First 1
$out = Join-Path $root 'build'
New-Item -ItemType Directory -Force $out | Out-Null
& $ca65.FullName -o "$out\colourmix.o" "$root\tests\colourmix\colourmix.s"
if ($LASTEXITCODE) { exit 1 }
& $ld65.FullName -C "$root\c64.cfg" -o "$out\colourmix.prg" "$out\colourmix.o"
if ($LASTEXITCODE) { exit 1 }
Write-Host "Built build\colourmix.prg"
if ($Run) {
    $vice = Get-ChildItem "$root\tools\vice" -Recurse -Filter x64sc.exe | Select-Object -First 1
    Start-Process $vice.FullName -ArgumentList @('-autostart', "`"$out\colourmix.prg`"")
}
