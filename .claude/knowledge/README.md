# Knowledge Base: CekJalan & Raspberry Pi (`AdminPI`)

Direktori ini menyimpan hasil inspeksi **read-only** terhadap Raspberry Pi (`AdminPI`) yang terhubung lewat Orca serta analisis integrasinya dengan proyek dashboard **CekJalan**.

> **Tanggal pencatatan**: 2026-12-06  
> **Status perubahan di Raspberry Pi**: Belum ada file program/data pada disk Raspberry Pi yang diubah saat inspeksi ini.  
> **Prinsip wajib**: Selalu buat **backup penuh** sebelum memperbaiki bug, mengubah konfigurasi, atau melakukan upgrade di Raspberry Pi.

---

## Daftar Dokumen

1. [raspberry-pi-adminpi.md](./raspberry-pi-adminpi.md)  
   Inventaris lengkap perangkat keras, OS, koneksi Orca, sensor USB, struktur folder `/home/adminpi` & `/home/adminpi/jalan rusak`, daftar skrip Python, model YOLO/NCNN, environment Python, dan kondisi `output/`.
2. [home-server.md](./home-server.md)  
   Inventaris lengkap Home Server (`ido@ido`), lokasi direktori `/home/ido/cekJalan`, port Docker Compose (`8080`, `3001`, `5433`), IP jaringan, serta catatan permission `root`/`docker`.
3. [integrasi-cekjalan-dan-temuan.md](./integrasi-cekjalan-dan-temuan.md)  
   Analisis kesenjangan (*gap*) antara output Raspberry Pi dan sistem `CekJalan` (`backend/server.js` + `web_dashboard/src/App.jsx`), daftar bug yang ditemukan, serta rencana backup & upgrade bertahap.

---

## Ringkasan Cepat Arsitektur Saat Ini

```text
[ Raspberry Pi 5 (AdminPI / pintulab) ]
  ├─ Kamera USB : Logitech Brio 100 (/dev/video0)
  ├─ GPS USB    : u-blox 7 (/dev/ttyACM0)
  ├─ Model YOLO : wwn/best.pt atau weights/best.pt (PyTorch CPU)
  └─ Saat ini   : TIDAK sedang berjalan; skrip gps_mqtt*.py hanya publish
                  ke topik MQTT `gps/bs708/data` saat ada deteksi.
                         │
                         ▼ (MQTT TCP 160.187.144.142:1883 — teruji reachable)
[ Broker MQTT: 160.187.144.142 ]
  ├─ Topik `gps/bs708/data`      ──► Web Dashboard (hanya update marker biru Patroli `gpsDevices`)
  └─ Topik `jalan/rusak/laporan` ──► Web Dashboard (marker laporan kerusakan & alert)
                         ▲
                         │ (Publish laporan baru/duplikat/update status)
[ CekJalan Backend (Node.js + PostGIS) ]
  └─ Endpoint `POST /api/reports` (menerima foto multipart + koordinat + severity)
```
