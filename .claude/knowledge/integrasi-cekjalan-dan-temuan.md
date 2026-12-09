# Temuan Teknis, Kesenjangan Integrasi CekJalan, & Rencana Upgrade

Dokumen ini membandingkan implementasi saat ini di Raspberry Pi (`AdminPI`) dengan kode backend & web dashboard **CekJalan**:
- Backend: `backend/server.js`
- Web Dashboard: `web_dashboard/src/App.jsx`, `web_dashboard/src/services/configService.js`, `web_dashboard/src/components/DashboardOverview.jsx`, `web_dashboard/src/components/CenterMapColumn.jsx`

---

## 1. Bug & Masalah Kritis yang Ditemukan di Raspberry Pi

### 1.1 Syntax Error pada `gps_mqtt_wwn.py` (Baris 430)
Di fungsi `parse_args()`:
```python
if args.videois not None:
```
Kurang spasi antara `args.video` dan `is`, menyebabkan `SyntaxError` sehingga `gps_mqtt_wwn.py` gagal dijalankan.

### 1.2 Korupsi File JSON (`41` file `0 byte`)
Di `gps_mqtt_wwn.py` & `gps_mqtt.py`:
```python
json_path.write_text(json.dumps(record, indent=2, ensure_ascii=False), encoding="utf-8")
```
Penulisan langsung ke file target tidak bersifat atomik. Saat Pi kehilangan daya atau proses terputus mendadak (terlihat pada log timestamp `Nov 19 22:43`), file JSON tersisa sebagai file `0 byte`.
- **Perbaikan**: Tulis ke file sementara (mis. `.<nama>.tmp`) lalu `os.replace()` setelah `flush`/`fsync`.

### 1.3 `run_road_damage_ncnn.py` Tidak Sinkron dengan Path User
`run_road_damage_ncnn.py` masih mengarah ke `/home/pi/road_damage_system/model/best_ncnn_model` dan `/home/pi/road_damage_system/output_ncnn`, sedangkan di Pi ini user-nya adalah `adminpi` dan foldernya `/home/adminpi/jalan rusak/`. Selain itu paket `ncnn` belum terpasang di `.venv`.

---

## 2. Celah Integrasi antara Raspberry Pi dan Sistem `CekJalan`

### 2.1 Deteksi YOLO Pi Tidak Masuk sebagai Laporan Kerusakan di Dashboard & Database
- **Kondisi di Pi**: `gps_mqtt.py` dan `gps_mqtt_wwn.py` mem-publish ke topik **`gps/bs708/data`** saja.
- **Perilaku Dashboard (`web_dashboard/src/App.jsx` baris 197–250)**:
  - Topik **`jalan/rusak/laporan`** (atau payload yang memiliki `report_id` / `severity`) masuk ke state `reports` (daftar laporan kerusakan, marker kerusakan di peta, analitik grafik, notifikasi suara, dan tabel disposisi).
  - Topik **`gps/bs708/data`** hanya masuk ke state `gpsDevices` (ikon biru **Unit Patroli `P`** di peta), **bukan** sebagai laporan kerusakan dan **tidak tersimpan** ke PostgreSQL/PostGIS backend.
- **Dampak**: Deteksi lubang oleh YOLO di Raspberry Pi **tidak pernah tercatat sebagai laporan kerusakan** di database maupun daftar laporan dashboard.

### 2.2 Foto Deteksi Tidak Terkirim ke Server
- **Kondisi di Pi**: `make_mqtt_payload()` hanya mengirim nama file lokal (`"link_gambar": "damage_....jpg"`), sementara file `.jpg` tetap berada di SD card Pi (`output/images/`).
- **Kebutuhan Backend (`backend/server.js`)**:
  - Endpoint `POST /api/reports` menerima `multipart/form-data` dengan field `photo` (file gambar), `device_id`, `latitude`, `longitude`, `severity`, `description`, `address`, `client_report_id`.
  - Backend menyimpan gambar ke `uploads/`, menjalankan deduplikasi spasial radius 10 meter (`ST_DWithin` PostGIS), menyimpan ke tabel `reports`, lalu mem-publish event lengkap (`report_id`, `short_code`, `photo_url`, `severity`, `status`, dll.) ke topik MQTT **`jalan/rusak/laporan`**.
- **Catatan Penting**: `backend/server.js` memiliki rate limiter `MAX_REPORTS_PER_HOUR = 5` per `device_id`. Jika Raspberry Pi mengirim banyak deteksi berulang dengan satu `device_id` (`raspberrypi-gps-bs708`), pengiriman ke-6 dalam 1 jam akan ditolak `HTTP 429` kecuali backend menyediakan endpoint/bypass/limit khusus perangkat patroli (atau Pi melakukan deduplikasi/interval lebih ketat + backend mengenali perangkat patroli/API key).

### 2.3 Posisi Patroli GPS Tidak Ter-update Saat Tidak Ada Lubang
- Di `gps_mqtt.py` & `gps_mqtt_wwn.py`, `publisher.publish(...)` hanya dipanggil di dalam `if count and ...:` (hanya saat ada deteksi YOLO).
- Saat kendaraan melaju di jalan mulus, marker biru Patroli (`gpsDevices`) di dashboard tidak bergerak.
- Selain itu, `make_mqtt_payload()` tidak menyertakan `speed` / `speed_kmh` yang dibaca oleh UI tooltip patroli di dashboard (`dev.speed || 0 km/h`).

### 2.4 Perbedaan Kelas Model `weights/` vs `wwn/`
- `weights/best_ncnn_model/metadata.yaml` menunjukkan 6 kelas bahasa Indonesia (`lubang`, `pengelupasan_lapisan_permukaan`, `retak_blok`, `retak_kulit_buaya`, `retak_memanjang`, `retak_pinggir`).
- `wwn/args.yaml` dilatih pada dataset `RDD2022` (`yolo26n.pt`, `imgsz: 640`). Kelas deteksi perlu dipetakan secara eksplisit ke level `severity` CekJalan (`ringan`, `sedang`, `berat`).

---

## 3. Keandalan & Performa Edge (Raspberry Pi 5)

1. **Performa Inferensi (PyTorch `.pt` vs NCNN)**:
   - Saat ini `gps_mqtt.py` & `gps_mqtt_wwn.py` menjalankan `.pt` lewat PyTorch CPU pada `imgsz=640`.
   - Upgrade ke model NCNN (`ncnn` di `.venv` + ekspor `wwn/best.pt` ke format NCNN) akan mempercepat inferensi di CPU ARM64 Pi 5 secara signifikan.
2. **Ketahanan Offline (Store-and-Forward)**:
   - Paho MQTT hanya menyimpan antrean pesan di RAM (`max_queued_messages_set(100)`). Jika Pi kehilangan sinyal seluler/Wi-Fi lalu mati/reboot, pesan dan foto yang belum terunggah hilang dari antrean pengiriman.
   - Perlu antrean persisten berbasis SQLite lokal (`pending` -> `uploaded`) agar foto dan event tetap terkirim saat internet kembali.
3. **Otomasi Boot (`systemd`) & Manajemen Disk**:
   - Menambahkan service `systemd` dengan `Restart=always` untuk operasi headless di kendaraan.
   - Menambahkan rotasi/pembersihan otomatis folder `output/images` & `output/json` (atau batas retensi ukuran/hari) agar microSD `29G` (sisa `10G`) tidak penuh.

---

## 4. Prosedur Backup & Upgrade yang Disarankan

### Langkah 0: Wajib Backup Terlebih Dahulu
Sebelum mengubah skrip apa pun di `AdminPI`:
1. Buat folder backup di Pi (mis. `/home/adminpi/backups/pre-upgrade-YYYYMMDD/`).
2. Arsipkan seluruh `/home/adminpi/jalan rusak` (kecuali `.venv` yang besar, sambil menyimpan `.venv/bin/pip freeze > requirements_venv.txt`) serta skrip `~/*.py` ke file `.tar.gz`.
3. Verifikasi integritas arsip (`tar -tzf ...`) dan opsional salin arsip backup ke mesin lokal (`CekJalan`).

### Urutan Upgrade Setelah Backup Terverifikasi
1. **Perbaiki bug dasar & safety**: perbaiki typo `args.videois` di `gps_mqtt_wwn.py`, ganti penulisan JSON menjadi *atomic write*.
2. **Integrasi penuh Pi -> Backend CekJalan -> Dashboard**:
   - Pisahkan 2 jalur data di Pi:
     - **Heartbeat GPS patroli** berkala (misal tiap 2–5 detik jika GPS fix valid) ke MQTT `gps/bs708/data` (sertakan `speed`).
     - **Event deteksi kerusakan jalan** (dengan cooldown + deduplikasi jarak agar tidak spam) mengunggah foto + koordinat + mapping `severity` ke Backend `POST /api/reports` (dan sesuaikan pengecualian/konfigurasi rate-limit perangkat patroli di `backend/server.js`).
3. **Optimasi NCNN**: pasang `ncnn` di `.venv`, ekspor model aktif ke NCNN, uji FPS & akurasi dengan `video_tes.mp4`.
4. **Produksi Lapangan**: tambahkan antrean offline SQLite, `systemd` service, serta kebijakan retensi folder `output/`.
