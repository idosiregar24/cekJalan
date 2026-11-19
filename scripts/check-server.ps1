# ====================================================================
# CEKJALAN SERVER AUDIT SCRIPT (PowerShell / Windows)
# ====================================================================

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "🔍 CEKJALAN SERVER SYSTEM AUDIT (WINDOWS)" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

# 1. OS & Node
Write-Host "`n[1] INFORMASI SISTEM & RUNTIME:" -ForegroundColor Yellow
Write-Host "OS: $((Get-CimInstance Win32_OperatingSystem).Caption) $((Get-CimInstance Win32_OperatingSystem).OSArchitecture)"
try {
    $nodeVer = node --version
    Write-Host "✓ Node.js: $nodeVer" -ForegroundColor Green
} catch {
    Write-Host "✗ Node.js: Tidak ditemukan" -ForegroundColor Red
}

try {
    $dockerVer = docker --version
    Write-Host "✓ Docker: $dockerVer" -ForegroundColor Green
} catch {
    Write-Host "⚠ Docker: Belum terpasang di Windows ini (Akan dideploy ke Home Server)" -ForegroundColor DarkYellow
}

# 2. Port Check (8080, 3000, 5432)
Write-Host "`n[2] PENGECEKAN KETERSEDIAAN PORT LOKAL:" -ForegroundColor Yellow
$ports = @(8080, 3000, 5432, 5173)
foreach ($p in $ports) {
    $active = Get-NetTCPConnection -LocalPort $p -ErrorAction SilentlyContinue
    if ($active) {
        Write-Host "• Port $p : DIGUNAKAN (Process ID: $($active[0].OwningProcess))" -ForegroundColor Cyan
    } else {
        Write-Host "✓ Port $p : TERSEDIA (Bebas)" -ForegroundColor Green
    }
}

# 3. MQTT Broker Connectivity (160.187.144.142)
Write-Host "`n[3] UJI KONEKTIVITAS KE BROKER MQTT (160.187.144.142):" -ForegroundColor Yellow
$mqttHost = "160.187.144.142"

$t1883 = Test-NetConnection -ComputerName $mqttHost -Port 1883 -WarningAction SilentlyContinue
if ($t1883.TcpTestSucceeded) {
    Write-Host "✓ Port TCP 1883 ($mqttHost): TERHUBUNG" -ForegroundColor Green
} else {
    Write-Host "⚠ Port TCP 1883 ($mqttHost): GAGAL" -ForegroundColor Red
}

$t9001 = Test-NetConnection -ComputerName $mqttHost -Port 9001 -WarningAction SilentlyContinue
if ($t9001.TcpTestSucceeded) {
    Write-Host "✓ Port WebSocket 9001 ($mqttHost): TERHUBUNG" -ForegroundColor Green
} else {
    Write-Host "⚠ Port WebSocket 9001 ($mqttHost): GAGAL" -ForegroundColor Red
}

# 4. Local IP
Write-Host "`n[4] ALAMAT IP LOKAL KOMPUTER:" -ForegroundColor Yellow
Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike "127.*" } | ForEach-Object {
    Write-Host "  👉 $($_.InterfaceAlias) : $($_.IPAddress)" -ForegroundColor White
}

Write-Host "`n============================================================" -ForegroundColor Cyan
Write-Host "✅ AUDIT SELESAI" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
