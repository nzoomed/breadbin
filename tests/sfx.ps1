# sfx.ps1 - the sound effects, heard: VICE records its sound to a WAV file
# while the test asks the engine (on its title screen, where nothing else
# makes a sound) for each of the test level's six effects in turn. Each must
# be heard, start at the pitch the level gives it, and last about as long.
# Run build.ps1 first (the normal build). Writes build\sfx-test.wav.
param([int]$Port = 6508)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$build = Join-Path $root 'build'
. (Join-Path $PSScriptRoot 'vicemon.ps1')

$lbl = @{}
foreach ($l in Get-Content (Join-Path $build 'engine.lbl')) {
    $q = $l.Split(' '); if ($q.Count -ge 3) { $lbl[$q[2].TrimStart('.')] = [Convert]::ToInt32($q[1], 16) }
}
# the effects, as the game file holds them
$prg = [IO.File]::ReadAllBytes((Join-Path $build 'engine.prg'))
$lv = 2 + $lbl['level_file'] - 0x801
$so = $lv + ($prg[$lv + 66] + 256 * $prg[$lv + 67])
$count = $prg[$so]
$names = 'jump', 'coin', 'stomp', 'hurt', 'goal', 'game over', 'shooting', 'block', 'pickup'
# sfx_req holds an effect's importance (sfx_pri in src\sfx.inc), not its number
$pri = $prg[(2 + $lbl['sfx_pri'] - 0x801)..(2 + $lbl['sfx_pri'] - 0x801 + 8)]

$wav = Join-Path $build 'sfx-test.wav'
Remove-Item $wav -ErrorAction SilentlyContinue
$vm = Start-ViceMon "-sound -sounddev wav -soundarg `"$wav`" -soundrate 22050 -autostartprgmode 1 -autostart `"$build\engine.prg`"" $Port
try {
    if (-not (Wait-Mem $vm $lbl['gstate'] 1 30)) { throw 'the title screen did not come' }
    Set-Mem $vm $lbl['m_on'] ([byte[]](0))                      # the title music off: only the effects are heard
    Set-Mem $vm 0xd400 ([byte[]](,0 * 14))
    $t0 = Get-Date
    $asked = @()
    for ($e = 0; $e -lt $count; $e++) {
        Start-Sleep -Milliseconds 2000                          # (game over is heard for 1.5 s: it must not run into the next)
        $asked += ((Get-Date) - $t0).TotalSeconds
        Set-Mem $vm $lbl['sfx_req'] ([byte[]]($pri[$e]))
    }
    Start-Sleep -Milliseconds 2000
} finally { Stop-ViceMon $vm }

# the sounds in the recording: 20 ms windows, loud or quiet
$b = [IO.File]::ReadAllBytes($wav)
$rate = [BitConverter]::ToInt32($b, 24); $win = [int]($rate / 50)
$n = [math]::Floor(($b.Length - 44) / 2 / $win)
$sounds = @(); $on = $false
# the title music plays a moment before the test silences it: sounds count only
# after the first second of quiet (from half a second in: VICE sometimes pops as it starts)
$quiet = 0; $armed = $false
for ($w = 0; $w -lt $n; $w++) {
    $sum = 0.0; $zc = 0; $prev = 0
    for ($i = 0; $i -lt $win; $i++) {
        $v = [BitConverter]::ToInt16($b, 44 + ($w * $win + $i) * 2)
        $sum += $v * $v
        if (($v -ge 0) -ne ($prev -ge 0)) { $zc++ }
        $prev = $v
    }
    $loud = [math]::Sqrt($sum / $win) -gt 250
    if ($w -ge 25) { if ($loud) { $quiet = 0 } elseif (++$quiet -ge 50) { $armed = $true } }
    if ($loud -and -not $on) { $on = $true; $start = $w; $hz = 0; $counts = $armed }
    if ($on -and $w -eq $start + 1) { $hz = $zc * 25 }          # pitch in the first whole window
    if (-not $loud -and $on) { $on = $false; if ($w - $start -gt 1 -and $counts) { $sounds += @{ at = $start; frames = $w - $start; hz = $hz } } }
}

$fail = 0
"$($sounds.Count) sounds heard for $count asked for"
# more: a moment of the title song came before the test silenced it (how soon depends on how long
# the engine takes to start): the effects are the last ones
if ($sounds.Count -gt $count) { $sounds = $sounds[($sounds.Count - $count)..($sounds.Count - 1)] }
if ($sounds.Count -lt $count) { $fail++ }
for ($e = 0; $e -lt [math]::Min($count, $sounds.Count); $e++) {
    $o = $so + 1 + $e * 12
    $wave = $prg[$o]; $pitch = $prg[$o + 3] + 256 * $prg[$o + 4]; $slide = $prg[$o + 5] + 256 * $prg[$o + 6]
    if ($slide -ge 32768) { $slide -= 65536 }
    $len = $prg[$o + 8]
    $want = ($pitch + $slide) * 985248 / 16777216                 # (in the first whole window the pitch has slid once)
    $s = $sounds[$e]
    $pitchOk = $wave -band 128 -or [math]::Abs($s.hz - $want) -le [math]::Max(60, $want * 0.2)
    # a sound that sustains is heard while held; one without sustain fades during its decay
    $lenOk = if ($prg[$o + 2] -shr 4) { $s.frames -ge $len - 1 } else { $s.frames -ge 3 }
    $ok = $pitchOk -and $lenOk
    if (-not $ok) { $fail++ }
    "{0} {1,-10} heard for {2,3} frames (held {3}), pitch {4,5} Hz{5}" -f $(if ($ok) { 'ok  ' } else { 'FAIL' }), $names[$e], $s.frames, $len, $s.hz,
        $(if ($wave -band 128) { ' (noise)' } else { " (wanted about {0:n0})" -f $want })
}
if ($fail) { "$fail check(s) failed"; exit 1 }
'all sound effect checks passed'
