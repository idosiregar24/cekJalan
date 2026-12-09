@echo off
title CekJalan Launcher
echo ====================================================================
echo  CEKJALAN - SISTEM PELAPORAN JALAN RUSAK PUBLIK REAL-TIME
echo ====================================================================
echo Membuka Backend Service (Port 5000) dan Web Dashboard (Port 5173)...

start "CekJalan Backend (Port 5000)" cmd /k "cd /d %~dp0backend && node server.js"
start "CekJalan Dashboard (Port 5173)" cmd /k "cd /d %~dp0web_dashboard && npm run dev"

echo.
echo [OK] Kedua layanan telah dijalankan di jendela terminal terpisah!
echo - Web Command Center : http://localhost:5173
echo - Backend REST API   : http://localhost:5000
echo - MQTT Broker        : 160.187.144.142:1883
echo.
echo Tekan sembarang tombol untuk menutup launcher ini...
pause >nul
