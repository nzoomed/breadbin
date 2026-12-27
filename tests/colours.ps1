# colours.ps1 - are the screen's colours right after every scroll step? The engine rewrites only the rows whose colours change
# (col_skip, main.s). In Sundown Gulch's ambushes, with the sheriff running, jumping and shooting, each
# frame's colour RAM is compared with the map, cell by cell. Run build.ps1 and games\sundown-gulch\make.ps1 first.
#   .\tests\colours.ps1 [-Frames 400] [-Levels 1,2,15] [-Std PAL,NTSC]      (several can run at once, each with its own -Port)
# -Break makes the engine skip rows it shouldn't: the test must fail then.
param([int]$Port = 6536, [int]$Frames = 400, [string]$Levels = '1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16', [string]$Std = 'PAL', [switch]$Break)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$out = Join-Path $root 'build\sundown-gulch'
. (Join-Path $PSScriptRoot 'vicemon.ps1')
Add-Type @"
public static class ColourTest {
    // the cells of the screen (23 rows of 40) whose colour isn't the map's; rows above sky show the strips' first places
    public static int Wrong(byte[] screen, byte[] map, int place, int cy, int sky, int rows) {
        int n = 0;
        for (int r = 0; r < 23 && r + cy < rows; r++) {
            int at = (r + cy) * 104 + (r + cy < sky ? 0 : place);
            for (int c = 0; c < 40; c++) if (((screen[r * 40 + c] ^ map[at + c]) & 15) != 0) n++;
        }
        return n;
    }
}
"@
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
function B($vm, [string]$n) { (Get-Mem $vm $lbl[$n] 1 -Hold)[0] }
# where each ambush is, as speed.ps1's
$at = @{ 1 = @(152, 11); 2 = @(187, 10); 3 = @(138, 10); 4 = @(157, 10) }
$p = (Get-Content -Raw (Join-Path $root 'games\sundown-gulch\sundown-gulch.c64proj') | ConvertFrom-Json).project
for ($i = 5; $i -le $p.levels.Count; $i++) {
    $o = $p.levels[$i - 1].objects | Where-Object { $_.again } | Sort-Object { -$_.y }, x | Select-Object -First 1
    $at[$i] = @($o.x, $o.y)
}
$at[5] = @(122, 11)        # (there he would be at the town's end, where the view hardly moves)
foreach ($m in $Std.Split(',')) {
    foreach ($n in $Levels.Split(',') | ForEach-Object { [int]$_ }) {
        $b = [IO.File]::ReadAllBytes((Join-Path $out "level-$n.prg"))
        $b[$lvAt + 13] = $at[$n][0] -band 255; $b[$lvAt + 73] = $at[$n][0] -shr 8; $b[$lvAt + 14] = $at[$n][1]
        $b[$lvAt + 44] = $b[$lvAt + 44] -bor 1                # LF_FLAGS: play at once, no title
        $f = Join-Path $out "test-colours-$Port.prg"; [IO.File]::WriteAllBytes($f, $b)
        $vm = Start-ViceMon "-$($m.ToLower()) -autostartprgmode 1 -autostart `"$f`"" $Port
        try {
            if (-not (Stop-At $vm $lbl['game_logic'] 60)) { throw 'the game did not start' }
            if ($Break) {                                     # col_skip: "sbc DIF_R,x" then never says no (bmi + 0)
                $k = [array]::IndexOf([byte[]](Get-Mem $vm $lbl['col_skip'] 60 -Hold), [byte]0xfd)   # (the first sbc abs,x)
                if ($k -lt 0) { throw 'col_skip has changed' }
                Put $vm ($lbl['col_skip'] + $k + 4) ([byte[]](0))
            }
            $rows = B $vm 'map_ch'; $strip = 256 * (B $vm 'colmap_hi'); $sky = B $vm 'sky_lim'
            $seen = 0; $steps = 0; $bad = 0; $cells = 0; $was = $null
            for ($t = 0; $t -lt $Frames; $t++) {
                if (-not (Stop-At $vm $lbl['game_logic'])) { throw 'the game stopped' }
                # 60 frames right, 60 left; a jump every 48; fire every other 4 frames
                $bits = $(if ([math]::Floor($t / 60) % 2) { 4 } else { 8 }) -bor $(if ($t % 48 -lt 20) { 1 } else { 0 }) -bor $(if ($t % 8 -lt 4) { 16 } else { 0 })
                Put $vm $lbl['joy'] ([byte[]]((-bnot $bits) -band 255))
                Put $vm $lbl['invul'] ([byte[]](255)); Put $vm $lbl['ammo'] ([byte[]](0x50))
                $cy = B $vm 'cy'; $cx = B $vm 'cxs'
                if ($null -ne $was -and ($cy -ne $was[0] -or $cx -ne $was[1])) { $steps++ }
                $was = $cy, $cx
                if (B $vm 'colour_pending') { continue }      # (not written yet)
                $w = [ColourTest]::Wrong([byte[]](Get-Mem $vm 0xd800 920 -Hold), [byte[]](Get-Mem $vm $strip ($rows * 104) -Hold), $cx, $cy, $sky, $rows)
                $seen++; if ($w) { $bad++; $cells += $w }
            }
            Check "$m, level ${n}: $seen frames looked at, $steps scroll steps; wrong colours in $bad frames ($cells cells)" ($seen -gt $Frames / 2 -and $steps -ge 10 -and -not $bad)
        } finally { Stop-ViceMon $vm }
    }
}
if ($fail) { "FAILED: $fail"; exit 1 }
'ALL PASSED'
