#!/bin/bash
# ====================================================================
# CEKJALAN HOME SERVER AUDIT & DIAGNOSTIC SCRIPT (Linux / Ubuntu / Debian)
# Gunakan script ini untuk mengecek spesifikasi, port, docker, dan jaringan
# ====================================================================

echo "============================================================"
echo "🔍 CEKJALAN HOME SERVER SYSTEM AUDIT"
echo "============================================================"

# 1. Informasi Sistem Operasi & Arsitektur
echo -e "\n[1] SISTEM OPERASI & ARSITEKTUR:"
if [ -f /etc/os-release ]; then
    . /etc/os-release
    echo "OS: $NAME $VERSION"
else
    uname -s -r
fi
echo "Arsitektur CPU: $(uname -m)"

# 2. Spesifikasi Hardware (RAM & Disk)
echo -e "\n[2] SPESIFIKASI MEMORI (RAM) & DISK:"
free -h | grep -E "Mem|Total" || true
echo "--- Kapasitas Penyimpanan: ---"
df -h / | awk 'NR==1 || NR==2'

# 3. Status Docker & Docker Compose
echo -e "\n[3] STATUS DOCKER ENGINE & DOCKER COMPOSE:"
if command -v docker &> /dev/null; then
    echo "✓ Docker terpasang: $(docker --version)"
    if systemctl is-active --quiet docker; then
        echo "✓ Docker Daemon: BERJALAN (ACTIVE)"
    else
        echo "⚠ Docker Daemon: TIDAK BERJALAN (Jalankan: sudo systemctl start docker)"
    fi
else
    echo "✗ Docker BELUM terpasang! (Panduan install: https://get.docker.com)"
fi

if docker compose version &> /dev/null; then
    echo "✓ Docker Compose plugin terpasang: $(docker compose version)"
elif command -v docker-compose &> /dev/null; then
    echo "✓ docker-compose standalone terpasang: $(docker-compose --version)"
else
    echo "✗ Docker Compose BELUM terpasang!"
fi

# 4. Pengecekan Port yang Dibutuhkan (8080, 3000, 5432)
echo -e "\n[4] PENGECEKAN KETERSEDIAAN PORT (8080, 3000, 5432):"
CHECK_PORTS=(8080 3000 5432)
for port in "${CHECK_PORTS[@]}"; do
    if ss -tuln | grep -q ":$port "; then
        echo "⚠ Port $port: SUDAH DIGUNAKAN oleh proses lain!"
    else
        echo "✓ Port $port: TERSEDIA (Bebas untuk CekJalan)"
    fi
done

# 5. Uji Konektivitas Jaringan ke Broker MQTT (160.187.144.142)
echo -e "\n[5] UJI KONEKTIVITAS KE BROKER MQTT (160.187.144.142):"
MQTT_HOST="160.187.144.142"

# Uji TCP Port 1883
if timeout 3 bash -c "</dev/tcp/$MQTT_HOST/1883" 2>/dev/null; then
    echo "✓ Port MQTT TCP 1883 ($MQTT_HOST): TERHUBUNG"
else
    echo "⚠ Port MQTT TCP 1883 ($MQTT_HOST): GAGAL TERHUBUNG (Periksa firewall/koneksi internet)"
fi

# Uji WebSocket Port 9001
if timeout 3 bash -c "</dev/tcp/$MQTT_HOST/9001" 2>/dev/null; then
    echo "✓ Port MQTT WebSocket 9001 ($MQTT_HOST): TERHUBUNG"
else
    echo "⚠ Port MQTT WebSocket 9001 ($MQTT_HOST): GAGAL TERHUBUNG"
fi

# 6. Alamat IP Lokal Server
echo -e "\n[6] ALAMAT IP LOKAL SERVER (Untuk Akses Dashboard & Mobile APK):"
hostname -I | awk '{for(i=1;i<=NF;i++) if($i !~ /^127\./) print "  👉 http://" $i ":8080 (Web Dashboard) | http://" $i ":3000 (API)"}'

echo -e "\n============================================================"
echo "✅ AUDIT SELESAI"
echo "============================================================"
