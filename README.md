# CekJalan - Sistem Pelaporan Jalan Rusak Publik Real-time

Platform pemantauan jalan rusak dan sistem informasi geografis (GIS) real-time yang terintegrasi antara aplikasi mobile Android (Flutter), backend spasial (Node.js + PostGIS + MQTT), serta Web Command Center Dashboard (React 19 + Leaflet + Chart.js) siap deploy ke Home Server.

---

## 🏛️ Arsitektur Sistem

```
[ Warga di Lapangan ]
       │
       ▼ (Kamera Langsung + GPS Akurat + UUIDv7)
[ Aplikasi Android (Flutter) ]
       │
       ├─► Jika Offline: Antrean Lokal (SharedPreferences) ──► Auto-sync saat Online
       │
       ▼ (REST API: multipart/form-data)
[ Backend Service (Node.js Express) ]
       │
       ├─► Rate Limiter: Maks 5 Laporan / Jam / Device ID
       ├─► Deteksi Duplikasi Spasial (PostGIS Radius 10 Meter)
       │    ├─ Ada dalam 10m: report_count + 1 (Dukungan Warga)
       │    └─ Belum ada: Buat baris baru (#RPT-XXXX)
       ├─► Simpan Foto: /uploads/<photo>.jpg
       │
       ▼ (Publish Event JSON)
[ MQTT Broker: 160.187.144.142:1883 ]
       │
       │ Topik: jalan/rusak/laporan & gps/bs708/data
       ▼ (MQTT over WebSocket: Port 9001 /mqtt)
[ Web Command Center Dashboard (React 19 + Vite + Nginx) ]
       ├─ 🗺️ Peta Operasional & Mode Heatmap Densitas Kerusakan
       ├─ 📊 Analisis Statistik, Grafik Donut & Bar Chart (Chart.js)
       ├─ 📋 Tabel Disposisi Laporan & Ekspor GeoJSON (QGIS) / CSV (Excel)
       ├─ 📟 Live Terminal MQTT Stream & Telemetry Inspector
       └─ 🔔 Sistem Notifikasi Audio (Web Audio API) saat Laporan Berat
```

---

## 📁 Struktur Direktori

```
CekJalan/
├── docker-compose.yml           # Satu perintah deploy Home Server (Frontend + Backend + PostGIS)
├── backend/                     # Layanan Backend Node.js Express + PostGIS + MQTT
│   ├── uploads/                 # Direktori penyimpanan foto kamera warga
│   ├── Dockerfile               # Kontainerisasi Backend
│   ├── .env                     # Konfigurasi port, broker, dan database
│   ├── package.json
│   ├── schema.sql               # Skema PostgreSQL + PostGIS (Geometri EPSG:4326)
│   └── server.js                # Server REST API & MQTT Publisher
├── mobile/                      # Aplikasi Mobile Android (Flutter)
│   ├── android/
│   │   └── app/src/main/
│   │       └── AndroidManifest.xml # Izin Kamera, GPS, CleartextTraffic
│   ├── build/app/outputs/flutter-apk/
│   │   └── app-release.apk      # File installer Android APK siap pasang di HP
│   ├── lib/
│   └── pubspec.yaml
└── web_dashboard/               # Web Command Center Dashboard (React 19 + Vite)
    ├── Dockerfile               # Multi-stage build Nginx Alpine
    ├── nginx.conf               # Konfigurasi reverse proxy SPA, API, dan WebSocket
    ├── package.json
    ├── src/
    │   ├── components/          # Header, MapView, AnalyticsView, ReportsTableView, MqttInspectorView
    │   ├── services/            # ConfigService, AudioAlertService, ExportService
    │   └── App.jsx
    └── dist/                    # Output build production siap saji
```

---

## 🚀 Panduan Deploy ke Home Server

### Metode 1: Menggunakan Docker Compose (Sangat Direkomendasikan)
Cukup jalankan dari folder root proyek di Home Server Anda:
```bash
docker compose up -d --build
```
Semua service akan otomatis berjalan di latar belakang:
- **Web Dashboard**: `http://<IP-HOME-SERVER>:8080`
- **Backend API**: `http://<IP-HOME-SERVER>:5000`
- **PostGIS Database**: `localhost:5432`

### Metode 2: Menjalankan Manual (Node.js)
1. **Jalankan Backend:**
   ```bash
   cd backend
   npm install
   npm start
   ```
2. **Jalankan Web Dashboard:**
   ```bash
   cd web_dashboard
   npm install
   npm run dev
   ```
   Akses di browser: `http://localhost:5173` (atau jalankan `npm run build` lalu sajikan folder `dist` via Nginx / Caddy / Apache).

---

## 📱 Installer Android APK
File installer APK release siap pasang di HP warga:
- **Lokasi file:** `mobile/build/app/outputs/flutter-apk/app-release.apk`
- Fitur tersembunyi: **Ketuk ID Perangkat (misal `Warga #A8F12`) 5 kali berturut-turut** untuk membuka menu pengujian IP server dinamis.
