# Build the engine into build\engine.prg
#   .\build.ps1          normal build
#   .\build.ps1 -Debug   border colours show CPU time per frame
#   .\build.ps1 -Auto    camera follows a test path instead of the joystick
#   .\build.ps1 -Run     build, then start it in VICE
#   .\build.ps1 -Level x build with the level in levels\x\level.s (default: test)
#   .\build.ps1 -Shoot  the test level with shooting on (levels\test\level.s: SHOOT)
#   .\build.ps1 -Health the test level with hearts and ammunition (HEALTH; with -Shoot)
#   .\build.ps1 -LevelBin f   build with a level block the editor made (file f) instead
# The engine and the level are built separately; the level block is appended
# to the engine (the engine reads it from its own end, label level_data).
param([switch]$Debug, [switch]$Auto, [switch]$Shoot, [switch]$Health, [switch]$Run, [string]$Level = 'test', [string]$LevelBin)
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
$ldefs = @()
if ($Shoot) { $ldefs += @('-D', 'SHOOT') }   # the test level with its shooting settings
if ($Health) { $ldefs += @('-D', 'HEALTH') }  # ... with hearts and ammunition

& $ca65 -g @defs -I (Join-Path $root 'src') -o "$out\main.o"  (Join-Path $root 'src\main.s')
if ($LASTEXITCODE) { exit 1 }
& $ld65 -C (Join-Path $root 'c64.cfg') -m "$out\engine.map" -Ln "$out\engine.lbl" -o "$out\engine-only.prg" "$out\main.o"
if ($LASTEXITCODE) { exit 1 }

# The test tune (music\test-tune.s): a .sid file, as a tracker would make one.
# The test level holds its C64 data.
& $ca65 -g -I (Join-Path $root 'music') -o "$out\test-tune.o" (Join-Path $root 'music\test-tune.s')
if ($LASTEXITCODE) { exit 1 }
& $ld65 -C (Join-Path $root 'music\sid.cfg') -Ln "$out\test-tune.lbl" -o "$out\test-tune.sid" "$out\test-tune.o"
if ($LASTEXITCODE) { exit 1 }

# The level's map (levels\<name>\map.s: width, height, then the tiles row by
# row), packed by columns into build\<name>-map.bin for level.s to include:
# the distinct columns once each, then which one each column is (MP_* in
# src/level_format.inc). The editor packs the same way (LevelIO.packMap).
function Pack-Map([byte[]]$raw) {
    $w = $raw[0] + 256 * $raw[1]; $h = $raw[2] + 256 * $raw[3]
    if ($raw.Length -ne 4 + $w * $h) { throw "map.s: $($raw.Length - 4) tiles, not $w x $h" }
    $index = @{}; $cols = New-Object Collections.Generic.List[object]; $ids = New-Object byte[] $w
    for ($x = 0; $x -lt $w; $x++) {
        $col = [byte[]](0..($h - 1) | ForEach-Object { $raw[4 + $_ * $w + $x] })
        $key = [Convert]::ToBase64String($col)
        if (-not $index.ContainsKey($key)) { $index[$key] = $cols.Count; $cols.Add($col) }
        $ids[$x] = $index[$key]
    }
    if ($cols.Count -gt 256) { throw "map.s: $($cols.Count) different columns (at most 256)" }
    $runs = New-Object Collections.Generic.List[byte]; $ofs = @()
    $base = 1 + 2 * $cols.Count + $w
    foreach ($col in $cols) {
        $ofs += $base + $runs.Count
        $open = -1                                          # (where the count of a list of tiles is)
        for ($y = 0; $y -lt $h; ) {
            $n = 1; while ($y + $n -lt $h -and $col[$y + $n] -eq $col[$y]) { $n++ }
            if ($n -gt 2 -or ($n -eq 2 -and $open -lt 0)) { $runs.Add([byte]$n); $runs.Add($col[$y]); $open = -1 }
            else {
                if ($open -lt 0) { $open = $runs.Count; $runs.Add([byte]128) }
                for ($k = 0; $k -lt $n; $k++) { $runs.Add($col[$y]) }
                $runs[$open] = [byte]($runs[$open] + $n)
            }
            $y += $n
        }
    }
    $out = New-Object Collections.Generic.List[byte]
    $out.Add([byte]($cols.Count -band 255))
    foreach ($o in $ofs) { $out.Add([byte]($o -band 255)); $out.Add([byte]($o -shr 8)) }
    $out.AddRange($ids); $out.AddRange($runs)
    return ,$out.ToArray()
}
$mapSrc = Join-Path $root "levels\$Level\map.s"
if (Test-Path $mapSrc) {
    & $ca65 -I (Join-Path $root 'src') -o "$out\$Level-map.o" $mapSrc
    if ($LASTEXITCODE) { exit 1 }
    & $ld65 -C (Join-Path $root 'levels\level.cfg') -o "$out\$Level-map-raw.bin" "$out\$Level-map.o"
    if ($LASTEXITCODE) { exit 1 }
    [IO.File]::WriteAllBytes("$out\$Level-map.bin", (Pack-Map ([IO.File]::ReadAllBytes("$out\$Level-map-raw.bin"))))
}

# The level: a separate block, appended to the engine (the engine reads it
# from its own end, label level_data).
& $ca65 @ldefs -I (Join-Path $root 'src') --bin-include-dir $out -o "$out\level.o" (Join-Path $root "levels\$Level\level.s")
if ($LASTEXITCODE) { exit 1 }
& $ld65 -C (Join-Path $root 'levels\level.cfg') -o "$out\level.bin" "$out\level.o"
if ($LASTEXITCODE) { exit 1 }

$engine = [IO.File]::ReadAllBytes("$out\engine-only.prg")
if ($LevelBin) {                    # a level block made by the editor instead
    $lvl = [IO.File]::ReadAllBytes((Resolve-Path $LevelBin).Path)
    $Level = Split-Path $LevelBin -Leaf
} else { $lvl = [IO.File]::ReadAllBytes("$out\level.bin") }
# Where the level block goes (the engine moves it down there when it starts,
# over the image of its HICODE): the word at $0810 (main.s, start)
$lvAt = $engine[2 + 0x0810 - 0x0801] + 256 * $engine[3 + 0x0810 - 0x0801]
# The map (header bytes 26-27: its offset) and a tune after it (bytes 68-69)
# are copied away at start-up (to $A980 and $5900), so only what comes before
# the map must end below $4000. With the map go the characters and sprites after
# it; together they must fit the $1680 bytes there.
$mapOfs = $lvl[26] + 256 * $lvl[27]
$musOfs = $lvl[68] + 256 * $lvl[69]
$lvlEnd = $lvAt + $mapOfs
$mapLen = $(if ($musOfs) { $musOfs } else { $lvl.Length }) - $mapOfs
if ($lvlEnd -gt 0x4000) {
    Write-Host ("Engine + level up to the map end at `${0:X4}, past `$4000 (screen memory): {1} bytes too many" -f $lvlEnd, ($lvlEnd - 0x4000))
    exit 1
}
if ($mapLen -gt 0xC000 - 0xA980) {
    Write-Host ("The packed map, characters and sprites are {0} bytes: {1} too many" -f $mapLen, ($mapLen - (0xC000 - 0xA980)))
    exit 1
}
[IO.File]::WriteAllBytes("$out\engine.prg", [byte[]]($engine + $lvl))
$mus = if ($musOfs) { ", music {0}" -f ($lvl.Length - $musOfs) } else { '' }
Write-Host ("Built build\engine.prg ({0} bytes: engine {1}, level '{2}' {3}{5}, at `${6:X4}; up to its map it ends at `${4:X4})" -f ($engine.Length + $lvl.Length), $engine.Length, $Level, $lvl.Length, $lvlEnd, $mus, $lvAt)

# The editor (editor\index.html) appends its levels to this engine, and opens
# the test level as its example. Only a normal build goes there.
if (-not $Debug -and -not $Auto) {
    $gen = Join-Path $root 'editor\generated'
    New-Item -ItemType Directory -Force $gen | Out-Null
    $utf8 = New-Object Text.UTF8Encoding($false)
    [IO.File]::WriteAllText("$gen\engine.js",
        "// Made by build.ps1: the prebuilt engine (engine-only.prg)`nwindow.ENGINE_PRG_B64 = '" + [Convert]::ToBase64String($engine) + "';`n", $utf8)
    # the unpacker the editor puts in front of packed games (src\unpack.s)
    & $ca65 -g -o "$out\unpack.o" (Join-Path $root 'src\unpack.s')
    if ($LASTEXITCODE) { exit 1 }
    & $ld65 -C (Join-Path $root 'src\unpack.cfg') -Ln "$out\unpack.lbl" -o "$out\unpack.prg" "$out\unpack.o"
    if ($LASTEXITCODE) { exit 1 }
    [IO.File]::WriteAllText("$gen\unpack.js",
        "// Made by build.ps1: the unpacker for packed games (src\unpack.s)`nwindow.UNPACK_PRG_B64 = '" +
        [Convert]::ToBase64String([IO.File]::ReadAllBytes("$out\unpack.prg")) + "';`n", $utf8)
    # bank 0 of an EasyFlash cartridge: the start-up code (src\efboot.s)
    & $ca65 -g -o "$out\efboot.o" (Join-Path $root 'src\efboot.s')
    if ($LASTEXITCODE) { exit 1 }
    & $ld65 -C (Join-Path $root 'src\efboot.cfg') -Ln "$out\efboot.lbl" -o "$out\efboot.bin" "$out\efboot.o"
    if ($LASTEXITCODE) { exit 1 }
    [IO.File]::WriteAllText("$gen\efboot.js",
        "// Made by build.ps1: bank 0 of an EasyFlash cartridge, ROML then ROMH (src\efboot.s)`nwindow.EFBOOT_B64 = '" +
        [Convert]::ToBase64String([IO.File]::ReadAllBytes("$out\efboot.bin")) + "';`n", $utf8)
    # the title picture's viewer, which the editor puts after a title picture (src\picview.s)
    & $ca65 -g -I (Join-Path $root 'src') -o "$out\picview.o" (Join-Path $root 'src\picview.s')
    if ($LASTEXITCODE) { exit 1 }
    & $ld65 -C (Join-Path $root 'src\picview.cfg') -Ln "$out\picview.lbl" -o "$out\picview.bin" "$out\picview.o"
    if ($LASTEXITCODE) { exit 1 }
    [IO.File]::WriteAllText("$gen\picview.js",
        "// Made by build.ps1: the title picture's viewer, put after the picture (src\picview.s)`nwindow.PICVIEW_B64 = '" +
        [Convert]::ToBase64String([IO.File]::ReadAllBytes("$out\picview.bin")) + "';`n", $utf8)
    if ($Level -eq 'test' -and -not $LevelBin -and -not $Shoot -and -not $Health) {
        [IO.File]::WriteAllText("$gen\example.js",
            "// Made by build.ps1: the test level block (levels\test\level.s)`nwindow.EXAMPLE_LEVEL_B64 = '" + [Convert]::ToBase64String($lvl) + "';`n", $utf8)
    }
}

if ($Run) {
    $vice = Find-Tool 'x64sc' 'tools\vice'
    Start-Process $vice -ArgumentList @('-autostart', "`"$out\engine.prg`"", '-moncommands', "`"$out\engine.lbl`"")
}
