# ====================================================================
# CekJalan Local Runner (Windows PowerShell)
# ====================================================================

$backendDir = "C:\Users\user\Documents\Portofolio, Lomba dan Project\CekJalan\backend"
$dashboardDir = "C:\Users\user\Documents\Portofolio, Lomba dan Project\CekJalan\web_dashboard"
$logDir = "C:\Users\user\Documents\Portofolio, Lomba dan Project\CekJalan\scripts\logs"

if (-not (Test-Path $logDir)) {
    New-Item -ItemType Directory -Path $logDir -Force | Out-Null
}

$backendOutLog = Join-Path $logDir "backend.log"
$backendErrLog = Join-Path $logDir "backend_err.log"
$frontendOutLog = Join-Path $logDir "frontend.log"
$frontendErrLog = Join-Path $logDir "frontend_err.log"

$p5000 = Get-NetTCPConnection -LocalPort 5000 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique
if ($p5000) { Stop-Process -Id $p5000 -Force -ErrorAction SilentlyContinue }

$p5173 = Get-NetTCPConnection -LocalPort 5173 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique
if ($p5173) { Stop-Process -Id $p5173 -Force -ErrorAction SilentlyContinue }

Write-Host "Memulai CekJalan Backend Service (Port 5000)..." -ForegroundColor Cyan
Start-Process -FilePath "node.exe" -ArgumentList "server.js" -WorkingDirectory $backendDir -RedirectStandardOutput $backendOutLog -RedirectStandardError $backendErrLog -WindowStyle Hidden

Write-Host "Memulai CekJalan Web Dashboard (Port 5173)..." -ForegroundColor Cyan
Start-Process -FilePath "cmd.exe" -ArgumentList "/c npm run dev" -WorkingDirectory $dashboardDir -RedirectStandardOutput $frontendOutLog -RedirectStandardError $frontendErrLog -WindowStyle Hidden

Start-Sleep -Seconds 3

Write-Host "============================================================" -ForegroundColor Green
Write-Host "[OK] CekJalan Berhasil Berjalan!" -ForegroundColor Green
Write-Host "Web Dashboard: http://localhost:5173" -ForegroundColor White
Write-Host "Backend API:   http://localhost:5000" -ForegroundColor White
Write-Host "Log Backend:   $backendOutLog" -ForegroundColor Gray
Write-Host "Log Frontend:  $frontendOutLog" -ForegroundColor Gray
Write-Host "============================================================" -ForegroundColor Green
