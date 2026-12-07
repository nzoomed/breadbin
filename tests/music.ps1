# music.ps1 - the music, heard: VICE records the game's sound. The title
# screen plays the test tune's song 2, whose first two bars are an F major
# chord, then G major; fire starts song 1, whose tune begins on E over C in
# the bass. The notes are found in the recording: the power of each pitch,
# octaves taken together, in short steps (the bass is read an octave up,
# C3-B3, where neighbouring notes are far enough apart to tell in 80 ms).
# Run build.ps1 first (the normal build).
# Writes build\music-test.wav.
param([int]$Port = 6509)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$build = Join-Path $root 'build'
. (Join-Path $PSScriptRoot 'vicemon.ps1')

$lbl = @{}
foreach ($l in Get-Content (Join-Path $build 'engine.lbl')) {
    $q = $l.Split(' '); if ($q.Count -ge 3) { $lbl[$q[2].TrimStart('.')] = [Convert]::ToInt32($q[1], 16) }
}

$wav = Join-Path $build 'music-test.wav'
Remove-Item $wav -ErrorAction SilentlyContinue
$vm = Start-ViceMon "-sound -sounddev wav -soundarg `"$wav`" -soundrate 22050 -autostartprgmode 1 -autostart `"$build\engine.prg`"" $Port
try {
    if (-not (Wait-Mem $vm $lbl['gstate'] 1 30)) { throw 'the title screen did not come' }
    $tTitle = Get-Date
    Start-Sleep -Milliseconds 5500                  # two bars of song 2 (2 x 16 rows x 7 frames)
    Send-Input $vm $lbl['game_logic'] $lbl['joy'] 0
    Send-Input $vm $lbl['game_logic'] $lbl['joy'] 0x10    # fire: the game, and song 1
    $tFire = Get-Date
    # which frame that was: anim_tick counts frames from the title's start (mod 256);
    # the clock (which also runs while the monitor holds VICE) says which 256
    $tick = (Get-Mem $vm $lbl['anim_tick'] 1)[0]
    $est = ($tFire - $tTitle).TotalSeconds * 50
    $frames = $tick + 256 * [math]::Round(($est - $tick) / 256)
    if (-not (Wait-Mem $vm $lbl['gstate'] 0 5)) { throw 'fire did not start the game' }
    Start-Sleep -Milliseconds 2000
} finally { Stop-ViceMon $vm }

Add-Type -TypeDefinition @'
using System;
public static class Notes {
    // The pitch class (0 = C ... 11 = B) with the most power between notes lo and hi
    // (C-0 = 0, A-4 = 57) in each window of `ms` milliseconds from `from` seconds for `secs` seconds.
    public static int[] Classes(short[] x, int rate, double from, double secs, int lo, int hi, int ms) {
        int win = rate * ms / 1000, n0 = (int)(from * rate), count = (int)(secs * 1000 / ms);
        int[] res = new int[count];
        for (int w = 0; w < count; w++) {
            int st = n0 + w * win; if (st + win > x.Length) { res[w] = -1; continue; }
            double[] pc = new double[12];
            for (int k = lo; k <= hi; k++) {
                double f = 440 * Math.Pow(2, (k - 57) / 12.0), cf = 2 * Math.Cos(2 * Math.PI * f / rate), s1 = 0, s2 = 0;
                for (int i = 0; i < win; i++) {
                    double h = 0.5 - 0.5 * Math.Cos(2 * Math.PI * i / win);
                    double s0 = x[st + i] * h + cf * s1 - s2; s2 = s1; s1 = s0;
                }
                pc[k % 12] += Math.Sqrt(Math.Max(0, s1 * s1 + s2 * s2 - cf * s1 * s2));
            }
            int best = 0; for (int c = 1; c < 12; c++) if (pc[c] > pc[best]) best = c;
            res[w] = best;
        }
        return res;
    }
    // The power of each pitch class between notes lo and hi over the whole stretch
    public static double[] Profile(short[] x, int rate, double from, double secs, int lo, int hi) {
        double[] pc = new double[12];
        int win = rate / 25, n0 = (int)(from * rate), count = (int)(secs * 25);
        for (int w = 0; w < count; w++) {
            int st = n0 + w * win; if (st + win > x.Length) break;
            for (int k = lo; k <= hi; k++) {
                double f = 440 * Math.Pow(2, (k - 57) / 12.0), cf = 2 * Math.Cos(2 * Math.PI * f / rate), s1 = 0, s2 = 0;
                for (int i = 0; i < win; i++) {
                    double h = 0.5 - 0.5 * Math.Cos(2 * Math.PI * i / win);
                    double s0 = x[st + i] * h + cf * s1 - s2; s2 = s1; s1 = s0;
                }
                pc[k % 12] += Math.Sqrt(Math.Max(0, s1 * s1 + s2 * s2 - cf * s1 * s2));
            }
        }
        return pc;
    }
}
'@

$b = [IO.File]::ReadAllBytes($wav)
$rate = [BitConverter]::ToInt32($b, 24)
$x = New-Object Int16[] ([int](($b.Length - 44) / 2))
[Buffer]::BlockCopy($b, 44, $x, 0, $x.Length * 2)

# the music starts with the title screen: the first sound after VICE's own start-up pop
$win = [int]($rate / 50); $onset = -1
for ($w = 25; $w * $win + $win -lt $x.Length -and $onset -lt 0; $w++) {
    $sum = 0.0
    for ($i = 0; $i -lt $win; $i++) { $v = $x[$w * $win + $i]; $sum += $v * $v }
    if ([math]::Sqrt($sum / $win) -gt 250) { $onset = $w * $win / $rate }
}
if ($onset -lt 0) { 'FAIL no music was heard'; exit 1 }
$fireAt = $onset + ($frames - 1) / 50               # (anim_tick is read a frame or two late: harmless)

$names = 'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'
function Most($classes) {
    $h = @{}; foreach ($c in $classes) { if ($c -ge 0) { $h[$c] = 1 + $h[$c] } }
    $top = $h.GetEnumerator() | Sort-Object Value -Descending | Select-Object -First 1
    return $top.Key
}
$fail = 0
function Expect([string]$what, [int]$got, [int]$want) {
    $ok = $got -eq $want
    "{0} {1}: {2}" -f $(if ($ok) { 'ok  ' } else { 'FAIL' }), $what, $names[$got]
    if (-not $ok) { $script:fail++ }
}
# A stretch (notes C4-C6) must sound more like its own chord than like the other
# one (the bars' harmonics and the arpeggio's quick steps add other notes too, so
# the two chords are compared: the harmony must change from one to the other)
function Expect-Chord([string]$what, [double]$from, [double]$secs, [int[]]$chord, [int[]]$other) {
    $pc = [Notes]::Profile($x, $rate, $from, $secs, 48, 72)
    $mine = ($chord | ForEach-Object { $pc[$_] } | Measure-Object -Sum).Sum
    $theirs = ($other | ForEach-Object { $pc[$_] } | Measure-Object -Sum).Sum
    $ok = $mine -gt $theirs * 1.2
    "{0} {1}: {2:n2} times as strong as the other chord" -f $(if ($ok) { 'ok  ' } else { 'FAIL' }), $what, ($mine / $theirs)
    if (-not $ok) { $script:fail++ }
}
"music heard from {0:n2} s; fire at about {1:n2} s" -f $onset, $fireAt
$bar = 16 * 7 / 50                                  # song 2: 16 rows of 7 frames
# (0.1 s in from each edge, for timing that is a little off)
Expect-Chord 'title, bar 1: F major (not G)' ($onset + 0.1) ($bar - 0.2) @(5, 9, 0) @(7, 11, 2)
Expect-Chord 'title, bar 2: G major (not F)' ($onset + $bar + 0.1) ($bar - 0.2) @(7, 11, 2) @(5, 9, 0)
Expect 'game, the tune starts on E' (Most ([Notes]::Classes($x, $rate, $fireAt + 0.15, 0.6, 48, 72, 40))) 4
Expect 'game, the bass is on C' (Most ([Notes]::Classes($x, $rate, $fireAt + 0.15, 1.5, 36, 47, 80))) 0
if ($fail) { "$fail check(s) failed"; exit 1 }
'all music checks passed'
