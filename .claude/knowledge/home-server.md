# Inventaris Home Server (`Home Server` / `ido@ido`)

## 1. Identitas & Koneksi Orca
- **Nama di Orca**: `Home Server`
- **SSH Target ID**: `ssh-1795876586873-po6imd` (`connected: true`)
- **Orca Environment ID**: `b33200a2-21f5-4424-93cc-758c2c25ea52`
- **Orca Runtime ID**: `038eb5a0-aab1-4552-ab8d-b0afb277ff8f` (versi Orca headless `1.4.287`)
- **Endpoint Tunnel**: `ws://127.0.0.1:61946/` -> remote port `6768`

---

## 2. Spesifikasi Sistem & Jaringan
- **User**: `ido` (`uid=1000`, `gid=1000`)
- **OS / Kernel**: `Linux ido 6.12.90+deb13-amd64 #1 SMP PREEMPT_DYNAMIC Debian 6.12.90-1 (2026-05-22) x86_64 GNU/Linux`
- **IP Jaringan**:
  - LAN: `192.168.1.33`
  - Tailscale: `100.106.151.46`
- **Penyimpanan (`/`)**: `/dev/sda2` — Total `916G`, Terpakai `65G` (`8%`), Tersisa `805G`.

---

## 3. Direktori Proyek CekJalan
- **Lokasi Proyek**: **`/home/ido/cekJalan`**
- **Git Remote**: `https://github.com/idosiregar24/cekJalan.git` (branch `main`)
- **Ownership & Permission**:
  - Folder `/home/ido/cekJalan` beserta file di dalamnya dimiliki **`root:root`** (`drwxr-xr-x` / `-rw-r--r--`).
  - Socket Docker `/var/run/docker.sock` dimiliki `root:docker` (`srw-rw----`), sedangkan user `ido` belum masuk grup `docker` dan `sudo` memerlukan password.
  - Artinya: sesi SSH/Orca sebagai `ido` hanya bisa **membaca** `/home/ido/cekJalan`; menulis ke `/home/ido/cekJalan` atau menjalankan `docker compose up -d --build` membutuhkan hak `root` / `sudo`.

---

## 4. Konfigurasi Docker & Port Layanan di Home Server
Kontainer yang berjalan dari `/home/ido/cekJalan/docker-compose.yml`:
1. **`cekjalan-dashboard`** (Nginx Alpine): port `8080:80`
2. **`cekjalan-backend`** (Node.js): port `3001:3000` (`PORT=3000`, `SERVER_BASE_URL=http://localhost:3001`, `MQTT_BROKER_URL=mqtt://160.187.144.142:1883`, `MQTT_TOPIC=jalan/rusak/laporan`, `DATABASE_URL=postgres://postgres:postgres@db:5432/cekjalan_db`)
   - Endpoint health lokal: `http://127.0.0.1:3001/api/health` (`status: ok`, `mqtt.connected: true`; mendukung PostgreSQL+PostGIS, PostgreSQL biasa dengan deduplikasi Haversine, serta reverse geocoding Nominatim OSM).
3. **`cekjalan-postgis`** (`postgis/postgis:16-3.4-alpine`): port `5433:5432`
4. **Layanan MQTT di host**: port `1883` (TCP) dan `9001` (WebSocket) aktif di `0.0.0.0`.

> **Penting saat deploy**: `docker-compose.yml` di Home Server memakai mapping backend `3001:3000` (berbeda dengan laptop lokal `5000:5000`), dan `web_dashboard/nginx.conf` berbeda dari lokal (`7e738b0...` vs `2930040...`). Jangan menimpa `docker-compose.yml` dan `web_dashboard/nginx.conf` di Home Server dengan versi lokal.

---

## 5. Folder Staging Update (Siap Diterapkan dengan `sudo`)
- **Lokasi staging**: `/home/ido/cekjalan-update/`
- Berisi 7 file pembaruan (`backend/server.js`, `web_dashboard/src/App.jsx`, `web_dashboard/src/services/configService.js`, `web_dashboard/src/components/DashboardOverview.jsx`, `web_dashboard/src/components/LiveCameraView.jsx`, `web_dashboard/src/components/Sidebar.jsx`, `web_dashboard/src/components/TopHeader.jsx`) dan skrip `apply_with_backup.sh`.
- Untuk menerapkan di Home Server: `sudo bash /home/ido/cekjalan-update/apply_with_backup.sh`
