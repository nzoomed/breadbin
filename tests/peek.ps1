# Run the current build\engine.prg in VICE for a while, then print labelled variables.
#   .\tests\peek.ps1 -Seconds 8 -Labels px,py,camx,camy
#   (2-byte values are shown as 16-bit little-endian; -Bytes sets how many to read)
param([int]$Seconds = 8, [string[]]$Labels = @('px', 'py', 'camx', 'camy'), [int]$Bytes = 2, [string[]]$Commands = @())
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$map = @{}
foreach ($l in Get-Content "$root\build\engine.lbl") {
    $p = $l.Split(' ')
    if ($p.Count -ge 3) { $map[$p[2].TrimStart('.')] = [Convert]::ToInt32($p[1], 16) }
}
$vice = Get-ChildItem "$root\tools\vice" -Recurse -Filter x64sc.exe | Select-Object -First 1
$p = Start-Process $vice.FullName -PassThru -WindowStyle Minimized -ArgumentList @(
    '-default', '-pal', '-sounddev', 'dummy', '-autostartprgmode', '1',
    '-autostart', "`"$root\build\engine.prg`"",
    '-remotemonitor', '-remotemonitoraddress', 'ip4://127.0.0.1:6510')
try {
    Start-Sleep $Seconds
    $c = New-Object System.Net.Sockets.TcpClient('127.0.0.1', 6510)
    $s = $c.GetStream(); $s.ReadTimeout = 2000
    $w = New-Object System.IO.StreamWriter($s); $w.AutoFlush = $true
    $buf = New-Object byte[] 65536
    function Send-Mon($cmd) {
        $w.WriteLine($cmd); Start-Sleep -Milliseconds 300
        try { return [Text.Encoding]::ASCII.GetString($buf, 0, $s.Read($buf, 0, $buf.Length)) } catch { return '' }
    }
    foreach ($name in $Labels) {
        if (-not $map.ContainsKey($name)) { "$name : no such label"; continue }
        $a = $map[$name]
        $t = Send-Mon(('m ${0:x4} ${1:x4}' -f $a, ($a + $Bytes - 1)))
        $m = ([regex]'>C:[0-9a-fA-F]{4}\s+((?:[0-9a-fA-F]{2}\s+)+)').Match($t)
        $v = $m.Groups[1].Value.Trim() -split '\s+' | Select-Object -First $Bytes | ForEach-Object { [Convert]::ToInt32($_, 16) }
        $words = for ($i = 0; $i -lt $v.Count; $i += 2) { if ($i + 1 -lt $v.Count) { $v[$i] + 256 * $v[$i + 1] } else { $v[$i] } }
        '{0,-14} = {1}   bytes: {2}' -f $name, ($words -join ' / '), (($v | ForEach-Object { '{0:x2}' -f $_ }) -join ' ')
    }
    foreach ($cmd in $Commands) { Send-Mon($cmd) }
    $w.WriteLine('quit'); $c.Close()
} finally {
    Start-Sleep 1
    if (-not $p.HasExited) { $p.Kill() }
}
