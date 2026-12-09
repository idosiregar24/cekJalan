# Inventaris Raspberry Pi (`AdminPI` / `pintulab`)

## 1. Identitas & Koneksi Orca
- **Nama di Orca**: `AdminPI` (catatan: bukan `adminOI`)
- **SSH Target ID**: `ssh-1796538065768-fcbst2` (`connected: true`)
- **Orca Environment ID**: `5e08b4c9-1393-40a9-a74b-8d6dc91cb704`
- **Orca Runtime ID**: `1de63084-eb5e-4e9c-ac62-9b8b078af642` (versi Orca headless `1.4.287`)
- **Endpoint Tunnel**: `ws://127.0.0.1:59511/` -> remote port `6768`
- **Catatan Orca**: Saat inspeksi, `/home` didaftarkan sebagai folder workspace di Orca pada `AdminPI` untuk membuka sesi terminal read-only (`browser_unavailable` pada host headless ini).

---

## 2. Spesifikasi Hardware, OS, & Status Sistem
- **Board**: `Raspberry Pi 5 Model B Rev 1.0`
- **OS / Kernel**: `Linux pintulab 6.12.75+rpt-rpi-2712 #1 SMP PREEMPT Debian 1:6.12.75-1+rpt1 (2026-03-11) aarch64 GNU/Linux`
- **User**: `adminpi`
- **Memori**:
  - RAM: `7.9Gi` total (`901Mi` used, `6.2Gi` free, `7.0Gi` available)
  - Swap: `2.0Gi` (`0B` used)
- **Penyimpanan (`/`)**:
  - Device: `/dev/mmcblk0p2`
  - Total `29G` | Terpakai `18G` (`64%`) | Tersisa `10G`
- **Perangkat USB Terdeteksi (`lsusb` & `/dev`)**:
  - **GPS**: `U-Blox AG [u-blox 7]` (`1546:01a7`) -> `/dev/ttyACM0` (`/dev/serial/by-id/usb-u-blox_AG_-_www.u-blox.com_u-blox_7_-_GPS_GNSS_Receiver-if00`)
  - **Kamera**: `Logitech, Inc. Brio 100` (`046d:094c`) -> `/dev/video0`, `/dev/video1`
- **Proses & Layanan**:
  - `systemd --user` unit dikonfigurasi di `~/.config/systemd/user/cekjalan-pi.service` (`Restart=always`, memakai `.venv/bin/python`, menjalankan `gps_mqtt_wwn.py`).
  - Skrip `enable_linger.sh` tersedia untuk `sudo loginctl enable-linger adminpi` agar unit user tetap aktif tanpa login X/LightDM.
  - Catatan daya: `vcgencmd get_throttled` sempat melaporkan `0x50000` (under-voltage terdeteksi); pastikan adaptor 5V/5A stabil di lapangan.
- **Konektivitas ke Broker MQTT**:
  - `nc -zv -w 3 160.187.144.142 1883` -> **succeeded**.

---

## 3. Struktur Direktori `/home/adminpi`
Item utama di `/home/adminpi`:
- `jalan rusak/` — Direktori proyek utama deteksi kerusakan jalan + YOLO.
- Skrip GPS & kamera terpisah (versi awal):
  - `gps_mqtt.py` (4.092 B) — Hanya membaca NMEA `$GPGGA`/`$GNGGA` dari `/dev/ttyACM0` dan publish koordinat ke `160.187.144.142:1883` topik `gps/bs708/data`.
  - `gps_camera.py` (6.585 B) — Pembacaan kamera + GPS lokal.
  - `tes_gps.py` (924 B) — Pengujian serial GPS dengan `pynmea2`.
  - `no_gps.py` (9.110 B) — Skrip uji tanpa GPS.
  - `gpsenv/` (`203M`) — Virtual environment terpisah untuk skrip GPS awal.
- Proyek/file lain di home (tidak terkait CekJalan):
  - `best_int8 (1).tflite` (3,0 MB), `tes_camera_sampah.py`, `sampah/` (`16M`), `pintu_lab.py`, `percobaanpintu.py`.

---

## 4. Isi Direktori `/home/adminpi/jalan rusak/`

### A. Skrip Python
| File | Ukuran & Tanggal | Peran & Konfigurasi Utama |
|---|---|---|
| `gps_mqtt_wwn.py` | Versi upgrade (terverifikasi `py_compile`) | Mendukung NCNN (`wwn/best_ncnn_model`, fallback `wwn/best.pt`), tangkapan kamera MJPG 30 FPS + live stream MJPEG HTTP (`:8081`), antrean offline persisten SQLite `sync_queue.db` (sinkron otomatis ke backend saat internet tersambung), filter jarak diam GPS (`haversine_meters`, `4.0m` / `15.0s`), dan pembersihan disk otomatis (`cleanup_old_outputs`, melindungi item `pending`). |
| `gps_mqtt.py` | 17.435 B (Oct 24) | Versi sebelumnya. Memakai `/home/adminpi/jalan rusak/weights/best.pt`, `SHOW_PREVIEW=True`, `IMAGE_SIZE=640`, `FPS_LIMIT=8.0`. Publish MQTT ke `gps/bs708/data` **tanpa** field `detections` / `detection_count` (hanya koordinat GPS + `link_gambar`). |
| `road_damage_usb_camera_gps.py` | 12.655 B (Oct 24) | Pipeline kamera USB + GPS lokal tanpa MQTT. |
| `run_road_damage_ncnn.py` | 2.812 B (Oct 22) | Launcher NCNN untuk `road_damage_usb_camera_gps.py`, tetapi path masih hardcoded ke `/home/pi/road_damage_system/model/best_ncnn_model` dan `/home/pi/road_damage_system/output_ncnn`. |
| `no_gps.py` | 9.111 B (Oct 22) | Mode uji video lokal (`video_tes.mp4`, `LOOP_VIDEO=True`, `IMAGE_SIZE=320`, `FPS_LIMIT=5.0`, `ENABLE_GPS=False`, `SHOW_PREVIEW=True`) tanpa MQTT. |

### B. Model & Bobot YOLO
1. **`weights/` (`20M`)**:
   - `best.pt` (5.345.733 B, Sep 16) & `last.pt` (5.345.733 B, Sep 16).
   - `best_ncnn_model/` (dieksport `2026-10-22` dengan Ultralytics `8.4.153`):
     - `model.ncnn.bin` (9.547.020 B), `model.ncnn.param` (26.392 B), `model_ncnn.py`, `metadata.yaml`.
     - Deskripsi model: `Ultralytics YOLO26n`, `imgsz: [416, 416]`, 6 kelas:
       - `0: lubang`
       - `1: pengelupasan_lapisan_permukaan`
       - `2: retak_blok`
       - `3: retak_kulit_buaya`
       - `4: retak_memanjang`
       - `5: retak_pinggir`
2. **`wwn/`**:
   - `best.pt` (5.417.221 B, Oct 27)
   - `best_ncnn_model/` (`9.3 MB`, hasil ekspor `imgsz=640`, benchmark `~78.7 ms/frame` atau `~12.7 FPS` di Pi 5 vs `~249.7 ms / ~4.0 FPS` PyTorch)
   - `args.yaml` (1.631 B): hasil training `model: yolo26n.pt` pada `data: RDD2022/RDD_split/data.yaml`, `epochs: 200`, `imgsz: 640`, `save_dir: /mnt/670P/Road Damage Detection/runs/detect/rdd2022_yolov26/yolov26n3`.
3. **Arsip & Video Uji**:
   - `weights.zip` (`18M`), `video_tes.mp4` (`3.9M`).

### C. Python Virtual Environment (`.venv`)
- Python: `3.13.5`
- Paket kunci terverifikasi:
  - `torch 2.14.1`
  - `ultralytics 8.4.183`
  - `paho-mqtt 2.1.0`
  - `ncnn 1.0.20261020` & `pnnx 20260526` (terpasang untuk akselerasi inferensi CPU ARM64)

### D. Folder `output/` (`168M`)
- `output/images/`: `1.115` file `.jpg`.
- `output/json/`: `1.519` file `.json`.
- Ditemukan **`41` file JSON berukuran `0 byte`**, termasuk file-file terbaru tertanggal `Nov 19 22:43`.
- Contoh format JSON yang valid (`output/json/damage_20261112_185325_087189_no-gps.json`):
  - Menyimpan `event_id`, `timestamp`, `image_file`, `json_file`, `camera`, `model`, `gps` (`fix`, `latitude`, `longitude`, `altitude_m`, `satellites`, `gps_quality`, `speed_kmh`, `source_port`, `last_update`, `maps_url`), dan array `detections` (`class_id`, `class_name`, `confidence`, `bbox`).

### E. Riwayat Pengoperasian Terakhir (`.bash_history`)
Aktivitas terakhir pengguna di `~/jalan rusak/`:
- Mengedit `gps_mqtt_wwn.py` dengan `nano`
- Menjalankan `python gps_mqtt_wwn.py --video "video_tes.mp4" --preview`
- Mengecek ukuran & SHA-256 `wwn/best.pt`
- Menjalankan ulang `python gps_mqtt_wwn.py --video "video_tes.mp4" --preview` lalu beralih menjalankan `python no_gps.py`.
