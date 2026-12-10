# vicemon.ps1 - drive VICE from a test through its binary monitor: read and
# write memory, set the joystick, take screenshots. Dot-source it:
#   . "$PSScriptRoot\vicemon.ps1"
#   $vm = Start-ViceMon "-autostart game.prg"
#   Set-Joy $vm 0x10; Wait-Frames $vm 10; Get-Mem $vm 0x02 1; Save-Shot $vm 'x.png'; Stop-ViceMon $vm

$script:viceExe = (Get-ChildItem (Join-Path (Split-Path $PSScriptRoot) 'tools\vice') -Recurse -Filter x64sc.exe | Select-Object -First 1).FullName
$script:reqId = 0

function Start-ViceMon([string]$viceArgs, [int]$port = 6502) {
    $p = Start-Process $script:viceExe -PassThru -WindowStyle Minimized -ArgumentList (
        "-default -sounddev dummy -binarymonitor -binarymonitoraddress ip4://127.0.0.1:$port $viceArgs")
    $c = $null
    for ($i = 0; $i -lt 100 -and -not $c; $i++) {
        try { $c = New-Object Net.Sockets.TcpClient('127.0.0.1', $port) } catch { Start-Sleep -Milliseconds 100 }
    }
    if (-not $c) { throw 'VICE did not open its monitor' }
    Start-Sleep -Milliseconds 300
    if ($p.HasExited) { $c.Close(); throw "VICE stopped at once (a bad option, or port $port taken?): $viceArgs" }
    $vm = @{ proc = $p; client = $c; stream = $c.GetStream() }
    $vm.stream.ReadTimeout = 10000
    Resume-Vice $vm
    return $vm
}

function Stop-ViceMon($vm) {
    try { $vm.client.Close() } catch { }
    Stop-Process -Id $vm.proc.Id -ErrorAction SilentlyContinue
    $null = $vm.proc.WaitForExit(10000)                           # (so the port is free for the next one)
}

function Read-Exact($s, [int]$n) {
    $b = New-Object byte[] $n; $got = 0
    while ($got -lt $n) { $k = $s.Read($b, $got, $n - $got); if ($k -le 0) { throw 'VICE closed the monitor' }; $got += $k }
    return ,$b
}

# Sends a command; returns the body of its answer (other messages, such as
# "stopped" and "resumed" events, are skipped).
function Send-Cmd($vm, [byte]$cmd, [byte[]]$body = @()) {
    $id = ++$script:reqId
    $h = New-Object byte[] 11
    $h[0] = 2; $h[1] = 2
    [BitConverter]::GetBytes([int]$body.Length).CopyTo($h, 2)
    [BitConverter]::GetBytes([int]$id).CopyTo($h, 6)
    $h[10] = $cmd
    $vm.stream.Write($h, 0, 11)
    if ($body.Length) { $vm.stream.Write($body, 0, $body.Length) }
    while ($true) {
        $r = Read-Exact $vm.stream 12
        $len = [BitConverter]::ToInt32($r, 2)
        $data = if ($len) { Read-Exact $vm.stream $len } else { [byte[]]@() }
        if ([BitConverter]::ToInt32($r, 8) -eq $id) {
            if ($r[7]) { throw ("VICE refused command {0:x2}: error {1:x2}" -f $cmd, $r[7]) }
            return ,$data
        }
    }
}

function Resume-Vice($vm) { $null = Send-Cmd $vm 0xaa }       # exit the monitor: run on

# -Hold: VICE stays stopped (a few reads of one moment; Resume-Vice after)
function Get-Mem($vm, [int]$addr, [int]$len = 1, [switch]$Hold) {
    $b = [byte[]](0, ($addr -band 255), ($addr -shr 8), (($addr + $len - 1) -band 255), (($addr + $len - 1) -shr 8), 0, 0, 0)
    $d = Send-Cmd $vm 0x01 $b
    if (-not $Hold) { Resume-Vice $vm }
    return ,$d[2..($d.Length - 1)]
}

function Set-Mem($vm, [int]$addr, [byte[]]$bytes) {
    $end = $addr + $bytes.Length - 1
    $b = [byte[]](0, ($addr -band 255), ($addr -shr 8), ($end -band 255), ($end -shr 8), 0, 0, 0) + $bytes
    $null = Send-Cmd $vm 0x02 $b
    Resume-Vice $vm
}

# Runs until the CPU reaches addr, and stops there (the monitor stays open
# until Resume-Vice, or a Get-Mem or Set-Mem, which resume). Returns whether it got there.
function Stop-At($vm, [int]$addr, [int]$seconds = 20) {
    # (a temporary checkpoint never fires in VICE 3.10: set one, delete it after)
    $b = [byte[]](($addr -band 255), ($addr -shr 8), ($addr -band 255), ($addr -shr 8), 1, 1, 4, 0, 0)
    $cp = Send-Cmd $vm 0x12 $b                                    # checkpoint: exec
    $null = Send-Cmd $vm 0xaa
    $vm.stream.ReadTimeout = $seconds * 1000
    $hit = $false
    try {
        while (-not $hit) {
            $r = Read-Exact $vm.stream 12
            $len = [BitConverter]::ToInt32($r, 2)
            $d = if ($len) { Read-Exact $vm.stream $len } else { [byte[]]@() }
            # "stopped", there (not a stop left over from an earlier command)
            $hit = $r[6] -eq 0x62 -and $len -ge 2 -and ($d[0] + 256 * $d[1]) -eq $addr
        }
    } catch { } finally { $vm.stream.ReadTimeout = 10000 }
    $null = Send-Cmd $vm 0x13 ([byte[]]$cp[0..3])                 # delete it (this stops the CPU if it ran on)
    return $hit
}

# The game's input for one frame: stop where it has just read the joystick and
# replace what it read. bits: 1 up, 2 down, 4 left, 8 right, 16 fire (1 = pressed).
# at = the address of the instruction after read_input; joy = the input variable.
function Send-Input($vm, [int]$at, [int]$joy, [int]$bits) {
    if (-not (Stop-At $vm $at)) { throw 'the game did not reach its input' }
    Set-Mem $vm $joy ([byte[]]((-bnot $bits) -band 255))
}

# Real time passes; the C64 runs at its own speed (50 frames a second, or faster with -warp)
function Wait-Frames($vm, [int]$frames) { Start-Sleep -Milliseconds ([Math]::Max(20, $frames * 20)) }

# Waits until memory at addr holds value (or the time runs out); returns whether it did
function Wait-Mem($vm, [int]$addr, [int]$value, [int]$seconds = 20) {
    $t = [DateTime]::Now.AddSeconds($seconds)
    while ([DateTime]::Now -lt $t) {
        if ((Get-Mem $vm $addr 1)[0] -eq $value) { return $true }
        Start-Sleep -Milliseconds 200
    }
    return $false
}

# The screen as VICE shows it, saved as a PNG
function Save-Shot($vm, [string]$file) {
    $d = Send-Cmd $vm 0x84 ([byte[]](0, 0))                       # display get: 8 bits per pixel
    Resume-Vice $vm
    $fl = [BitConverter]::ToInt32($d, 0)                          # field length (bytes before the image)
    $w = [BitConverter]::ToUInt16($d, 4); $h = [BitConverter]::ToUInt16($d, 6)
    $ox = [BitConverter]::ToUInt16($d, 8); $oy = [BitConverter]::ToUInt16($d, 10)
    $iw = [BitConverter]::ToUInt16($d, 12); $ih = [BitConverter]::ToUInt16($d, 14)
    $at = 4 + $fl + 4                                             # then the image length, then the pixels
    Add-Type -AssemblyName System.Drawing
    $pal = Send-Cmd $vm 0x91 ([byte[]](0))                        # palette get
    Resume-Vice $vm
    $n = [BitConverter]::ToUInt16($pal, 0); $cols = @()
    for ($i = 0; $i -lt $n; $i++) { $o = 2 + $i * 4; $cols += [Drawing.Color]::FromArgb($pal[$o + 1], $pal[$o + 2], $pal[$o + 3]) }
    $bmp = New-Object Drawing.Bitmap $iw, $ih
    for ($y = 0; $y -lt $ih; $y++) { for ($x = 0; $x -lt $iw; $x++) { $bmp.SetPixel($x, $y, $cols[$d[$at + ($y + $oy) * $w + $x + $ox]]) } }
    $bmp.Save($file, [Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
}
