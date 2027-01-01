# CekJalan Command Center - Web Dashboard (Production / Home Server)

Aplikasi Web Dashboard monitoring jalan rusak dan GIS interaktif modern berbasis **React 19 + Vite + Leaflet + Chart.js + MQTT.js** yang dirancang siap dideploy ke **Home Server** (Docker, Portainer, CasaOS, Unraid, atau Nginx).

---

## 🌟 Fitur-Fitur Utama Command Center

1. **Peta Operasional Real-time (Leaflet + OpenStreetMap)**:
   - Marker animasi kustom dengan efek *radar-pulse* pada titik kritis (*severity: berat*).
   - Indikator pergerakan armada patroli GPS (*gps/bs708/data*) dengan ikon satelit/kendaraan.
   - **Mode Heatmap Kepadatan Kerusakan (`Leaflet.heat`)**: visualisasi densitas lubang jalan di seluruh kota secara real-time.
   - Switcher layer peta: OpenStreetMap Standard, Humanitarian OSM, dan Esri World Imagery (Satelit).
   - Drawer detail titik kerusakan dengan thumbnail foto (dapat di-zoom penuh), jumlah pelapor warga, dan link navigasi Google Maps.
   - Tombol disposisi perbaikan langsung (*Tugaskan Tim PUPR* -> *Tandai Selesai*).

2. **Analisis & Statistik Interaktif (Chart.js)**:
   - Doughnut Chart: Distribusi tingkat kerusakan jalan (Berat, Sedang, Ringan).
   - Bar Chart: Alur kerja penanganan titik (Menunggu -> Diproses -> Selesai).
   - Metrik ringkas: Total laporan, tingkat penyelesaian (%), rata-rata pelapor per titik, titik paling mendesak.
   - Tabel 5 jalan dengan laporan terbanyak dari warga.

3. **Tabel Manajemen Laporan & Ekspor Data**:
   - Kolom pencarian instan (kode `#RPT-XXXX`, nama jalan, ID perangkat, catatan).
   - Filter status dan tingkat keparahan.
   - Dropdown pengubah status laporan langsung (mengirim `PATCH /api/reports/:id/status` ke backend).
   - **Ekspor GeoJSON (RFC 7946)**: siap digunakan langsung pada software GIS seperti QGIS, ArcGIS, dan Mapbox.
   - **Ekspor CSV**: format spreadsheet UTF-8 dengan header rapi untuk laporan kedinasan.

4. **MQTT Live Stream Terminal Inspector**:
   - Terminal pemantau paket real-time dari topik `jalan/rusak/laporan` dan `gps/bs708/data`.
   - Filter per topik, jeda/lanjutkan stream, dan tombol salin JSON payload dengan satu ketukan.

5. **Audio Alert System (Web Audio API)**:
   - Suara chime peringatan otomatis berbunyi ketika ada laporan kerusakan berat (*critical alert*) yang baru masuk via MQTT.

6. **Pengaturan Home Server Dinamis**:
   - Dialog pengaturan untuk mengubah Base URL API Backend dan URL Broker MQTT WebSocket secara langsung dan disimpan di `localStorage`.

---

## 🚀 Panduan Menjalankan & Deploy ke Home Server

### Opsi A: Jalankan di Local / Development Mode
```bash
cd web_dashboard
npm install
npm run dev
```
Akses formulir pelapor di browser: `http://localhost:5173/`

Dashboard admin tersedia di `http://localhost:5173/admin` dan meminta login operator.
Browser perlu akses HTTPS (atau localhost saat development) untuk memberikan lokasi GPS.

---

### Opsi B: Deploy ke Home Server menggunakan Docker Compose (Rekomendasi)
Cukup jalankan satu perintah dari folder utama proyek:

```bash
docker compose up -d --build
```

Container yang akan berjalan otomatis:
1. **`cekjalan-dashboard`** (Port `8080`): Frontend React dioptimasi dengan Nginx Alpine.
2. **`cekjalan-backend`** (Port `3000`): Node.js Express REST API & MQTT Publisher.
3. **`cekjalan-postgis`** (Port `5432`): Database PostgreSQL 16 + PostGIS 3.4 dengan inisialisasi skema spasial otomatis.

Akses formulir pelapor di browser jaringan lokal (LAN) Home Server Anda:
`http://<IP-HOME-SERVER>:8080/` (Contoh: `http://192.168.1.100:8080/`)

Dashboard admin dapat dibuka melalui `http://<IP-HOME-SERVER>:8080/admin`.
Untuk akses internet, gunakan domain HTTPS agar GPS tersedia.

Jika Cloudflare Tunnel menambahkan hostname `admin.cekjalan.idosiregar.my.id` ke frontend ini,
hostname tersebut otomatis membuka dashboard admin pada `/`. Hostname utama tetap membuka formulir warga.
