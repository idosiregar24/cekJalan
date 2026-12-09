# ====================================================================
# CekJalan Local Stopper (Windows PowerShell)
# ====================================================================

$pBackend = Get-NetTCPConnection -LocalPort 5000, 3000 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique
if ($pBackend) {
    Stop-Process -Id $pBackend -Force -ErrorAction SilentlyContinue
    Write-Host "✓ Backend (PID: $pBackend) dihentikan." -ForegroundColor Yellow
} else {
    Write-Host "Backend tidak sedang berjalan." -ForegroundColor Gray
}

$p5173 = Get-NetTCPConnection -LocalPort 5173 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique
if ($p5173) {
    Stop-Process -Id $p5173 -Force -ErrorAction SilentlyContinue
    Write-Host "✓ Web Dashboard (Port 5173, PID: $p5173) dihentikan." -ForegroundColor Yellow
} else {
    Write-Host "Web Dashboard tidak sedang berjalan." -ForegroundColor Gray
}

Write-Host "Semua layanan CekJalan lokal berhasil dihentikan." -ForegroundColor Green
