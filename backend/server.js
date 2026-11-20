/**
 * ====================================================================
 * CEKJALAN BACKEND SERVICE (Node.js + Express + MQTT + PostGIS)
 * Sistem Pelaporan Jalan Rusak Publik Real-time
 * ====================================================================
 */

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const mqtt = require('mqtt');
const { Pool } = require('pg');
const { v4: uuidv4, v7: uuidv7 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const SERVER_BASE_URL = process.env.SERVER_BASE_URL || `http://localhost:${PORT}`;
const MQTT_BROKER_URL = process.env.MQTT_BROKER_URL || 'mqtt://160.187.144.142:1883';
const MQTT_TOPIC = process.env.MQTT_TOPIC || 'jalan/rusak/laporan';
const DEDUP_RADIUS = parseFloat(process.env.SPATIAL_DEDUP_RADIUS_METERS || '10.0');
const MAX_REPORTS_PER_HOUR = parseInt(process.env.MAX_REPORTS_PER_HOUR || '5', 10);

// Pastikan folder uploads tersedia
const UPLOADS_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// --------------------------------------------------------------------
// Middleware
// --------------------------------------------------------------------
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(UPLOADS_DIR));

// Logging sederhana untuk setiap request
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// --------------------------------------------------------------------
// Konfigurasi MQTT Client
// --------------------------------------------------------------------
let isMqttConnected = false;
console.log(`Menghubungkan ke Broker MQTT di ${MQTT_BROKER_URL}...`);

const mqttClient = mqtt.connect(MQTT_BROKER_URL, {
  reconnectPeriod: 5000,
  connectTimeout: 10000,
  clientId: `cekjalan_backend_${Math.random().toString(16).substring(2, 8)}`,
});

mqttClient.on('connect', () => {
  isMqttConnected = true;
  console.log(`[MQTT] Berhasil terhubung ke broker: ${MQTT_BROKER_URL}`);
});

mqttClient.on('error', (err) => {
  isMqttConnected = false;
  console.warn(`[MQTT] Peringatan koneksi broker: ${err.message}`);
});

mqttClient.on('offline', () => {
  isMqttConnected = false;
  console.warn('[MQTT] Broker sedang offline, mencoba menyambung kembali...');
});

function publishToMqtt(topic, payload) {
  if (!isMqttConnected) {
    console.warn(`[MQTT] Melewatkan publish (belum tersambung), payload:`, payload);
    return;
  }
  const messageStr = JSON.stringify(payload);
  mqttClient.publish(topic, messageStr, { qos: 1, retain: false }, (err) => {
    if (err) {
      console.error(`[MQTT] Gagal publish ke topik ${topic}:`, err.message);
    } else {
      console.log(`[MQTT] Berhasil publish ke ${topic}: ${payload.short_code || payload.report_id}`);
    }
  });
}

// --------------------------------------------------------------------
// Konfigurasi Database PostgreSQL / PostGIS dengan Graceful Fallback
// --------------------------------------------------------------------
let pool = null;
let isDbConnected = false;
const inMemoryReports = []; // Fallback in-memory jika PostgreSQL belum dikonfigurasi

if (process.env.DATABASE_URL) {
  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 3000,
  });

  pool.query('SELECT NOW(), PostGIS_Version()', (err, res) => {
    if (err) {
      console.warn(`[DATABASE] Tidak dapat terhubung ke PostgreSQL/PostGIS: ${err.message}`);
      console.warn(`[DATABASE] Sistem otomatis beralih ke Standalone Mode (In-Memory Geofencing)!`);
      isDbConnected = false;
    } else {
      isDbConnected = true;
      console.log(`[DATABASE] Terhubung ke PostgreSQL. PostGIS Version: ${res.rows[0].postgis_version}`);
    }
  });
}

// --------------------------------------------------------------------
// Konfigurasi Penyimpanan Gambar (Multer)
// --------------------------------------------------------------------
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, UPLOADS_DIR);
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    const uniqueName = `report_${Date.now()}_${Math.random().toString(36).substring(2, 7)}${ext}`;
    cb(null, uniqueName);
  },
});

const fileFilter = (req, file, cb) => {
  if (file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new Error('Hanya file gambar (JPEG/PNG) yang diperbolehkan!'), false);
  }
};

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: { fileSize: 15 * 1024 * 1024 }, // Maks 15MB
});

// --------------------------------------------------------------------
// In-Memory Rate Limiting per device_id (Max 5 laporan/jam)
// --------------------------------------------------------------------
const deviceReportTimestamps = new Map();

function checkRateLimit(deviceId) {
  const now = Date.now();
  const windowMs = 60 * 60 * 1000; // 1 Jam
  let timestamps = deviceReportTimestamps.get(deviceId) || [];

  // Filter hanya timestamp dalam 1 jam terakhir
  timestamps = timestamps.filter((t) => now - t < windowMs);

  if (timestamps.length >= MAX_REPORTS_PER_HOUR) {
    return false;
  }

  timestamps.push(now);
  deviceReportTimestamps.set(deviceId, timestamps);
  return true;
}

// --------------------------------------------------------------------
// Helper Jarak Haversine (Fallback Spasial jika DB Offline)
// --------------------------------------------------------------------
function calculateDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // Radius bumi dalam meter
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) *
    Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c; // Hasil dalam meter
}

// Helper generate Short Code (#RPT-XXXX)
function generateShortCode() {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let result = '#RPT-';
  for (let i = 0; i < 4; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

// --------------------------------------------------------------------
// API ROUTES
// --------------------------------------------------------------------

/**
 * 1. Health Check Endpoint
 * Digunakan untuk tombol "Tes Koneksi" di Modal Konfigurasi Mobile & Web Dashboard
 */
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    app: 'CekJalan Real-time Road Damage Monitoring Backend',
    timestamp: new Date().toISOString(),
    mqtt: {
      connected: isMqttConnected,
      broker: MQTT_BROKER_URL,
      topic: MQTT_TOPIC,
    },
    database: {
      connected: isDbConnected,
      mode: isDbConnected ? 'PostgreSQL/PostGIS' : 'Standalone In-Memory Geofencing',
    },
    version: '1.0.0',
  });
});

/**
 * 2. POST /api/reports - Buat atau Gabungkan Laporan Jalan Rusak
 * Mendukung multipart/form-data (foto kamera + metadata)
 */
app.post('/api/reports', upload.single('photo'), async (req, res) => {
  try {
    const {
      device_id,
      latitude,
      longitude,
      severity = 'sedang',
      description = '',
      address = '',
      client_report_id,
    } = req.body;

    if (!device_id || latitude === undefined || longitude === undefined) {
      return res.status(400).json({
        success: false,
        message: 'device_id, latitude, dan longitude wajib diisi.',
      });
    }

    const lat = parseFloat(latitude);
    const lon = parseFloat(longitude);

    if (isNaN(lat) || isNaN(lon)) {
      return res.status(400).json({
        success: false,
        message: 'Koordinat latitude atau longitude tidak valid.',
      });
    }

    // A. Validasi Rate Limit (Maksimal 5 laporan per jam per device_id)
    if (!checkRateLimit(device_id)) {
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path); // Hapus foto jika melanggar batas
      }
      return res.status(429).json({
        success: false,
        message: `Batas pengiriman laporan tercapai (maksimal ${MAX_REPORTS_PER_HOUR} laporan per jam per perangkat). Silakan coba lagi nanti.`,
      });
    }

    // Tentukan URL foto
    let photoUrl = '';
    if (req.file) {
      photoUrl = `${SERVER_BASE_URL}/uploads/${req.file.filename}`;
    }

    // B. Logika Spasial Deteksi Duplikat (Radius 10 Meter)
    if (isDbConnected && pool) {
      // Query PostGIS: Cari laporan aktif (status != 'selesai') dalam radius 10 meter
      const dedupQuery = `
        SELECT id, short_code, device_id, latitude, longitude, severity, description,
               photo_url, status, report_count, created_at, updated_at,
               ST_Distance(geom::geography, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) AS distance_meters
        FROM reports
        WHERE status != 'selesai'
          AND ST_DWithin(geom::geography, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)
        ORDER BY distance_meters ASC
        LIMIT 1;
      `;
      const dedupResult = await pool.query(dedupQuery, [lon, lat, DEDUP_RADIUS]);

      if (dedupResult.rows.length > 0) {
        // --- DUPLIKASI DITEMUKAN: Gabungkan laporan & naikkan report_count (+1) ---
        const existing = dedupResult.rows[0];
        const updateQuery = `
          UPDATE reports
          SET report_count = report_count + 1,
              updated_at = NOW(),
              photo_url = COALESCE(NULLIF($2, ''), photo_url)
          WHERE id = $1
          RETURNING *;
        `;
        const updatedRes = await pool.query(updateQuery, [existing.id, photoUrl]);
        const updatedReport = updatedRes.rows[0];

        // Catat ke audit log
        await pool.query(
          `INSERT INTO report_logs (report_id, device_id, action, ip_address, user_agent)
           VALUES ($1, $2, 'upvote_duplicate', $3, $4)`,
          [existing.id, device_id, req.ip, req.headers['user-agent'] || '']
        );

        // Publish ke MQTT
        const mqttPayload = {
          report_id: updatedReport.id,
          short_code: updatedReport.short_code,
          device_id: device_id,
          timestamp: updatedReport.updated_at,
          latitude: updatedReport.latitude,
          longitude: updatedReport.longitude,
          severity: updatedReport.severity,
          description: updatedReport.description,
          photo_url: updatedReport.photo_url,
          report_count: updatedReport.report_count,
          status: updatedReport.status,
          event_type: 'REPORT_INCREMENTED',
        };
        publishToMqtt(MQTT_TOPIC, mqttPayload);

        return res.status(200).json({
          success: true,
          is_duplicate: true,
          message: `Laporan serupa terdeteksi dalam radius ${Math.round(existing.distance_meters)}m. Dukungan Anda ditambahkan ke ${existing.short_code}!`,
          data: updatedReport,
        });
      }

      // --- TIDAK ADA DUPLIKASI: Buat baris laporan baru ---
      const reportId = client_report_id || uuidv7();
      const shortCode = generateShortCode();

      const insertQuery = `
        INSERT INTO reports (id, short_code, device_id, latitude, longitude, geom, address, severity, description, photo_url, status, report_count, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, ST_SetSRID(ST_MakePoint($5, $4), 4326), $6, $7, $8, $9, 'menunggu', 1, NOW(), NOW())
        RETURNING *;
      `;
      const insertRes = await pool.query(insertQuery, [
        reportId,
        shortCode,
        device_id,
        lat,
        lon,
        address,
        severity,
        description,
        photoUrl,
      ]);
      const newReport = insertRes.rows[0];

      // Catat ke audit log
      await pool.query(
        `INSERT INTO report_logs (report_id, device_id, action, ip_address, user_agent)
         VALUES ($1, $2, 'create', $3, $4)`,
        [newReport.id, device_id, req.ip, req.headers['user-agent'] || '']
      );

      // Publish ke MQTT
      const mqttPayload = {
        report_id: newReport.id,
        short_code: newReport.short_code,
        device_id: device_id,
        timestamp: newReport.created_at,
        latitude: newReport.latitude,
        longitude: newReport.longitude,
        severity: newReport.severity,
        description: newReport.description,
        photo_url: newReport.photo_url,
        report_count: newReport.report_count,
        status: newReport.status,
        event_type: 'NEW_REPORT',
      };
      publishToMqtt(MQTT_TOPIC, mqttPayload);

      return res.status(201).json({
        success: true,
        is_duplicate: false,
        message: 'Laporan kerusakan jalan baru berhasil dibuat!',
        data: newReport,
      });
    } else {
      // --- STANDALONE / IN-MEMORY FALLBACK (Jika DB belum dinyalakan) ---
      let duplicateReport = null;
      let minDistance = 999999;

      for (const item of inMemoryReports) {
        if (item.status !== 'selesai') {
          const dist = calculateDistanceMeters(lat, lon, item.latitude, item.longitude);
          if (dist <= DEDUP_RADIUS && dist < minDistance) {
            minDistance = dist;
            duplicateReport = item;
          }
        }
      }

      if (duplicateReport) {
        duplicateReport.report_count += 1;
        duplicateReport.updated_at = new Date().toISOString();
        if (photoUrl) duplicateReport.photo_url = photoUrl;

        const mqttPayload = {
          report_id: duplicateReport.id,
          short_code: duplicateReport.short_code,
          device_id: device_id,
          timestamp: duplicateReport.updated_at,
          latitude: duplicateReport.latitude,
          longitude: duplicateReport.longitude,
          severity: duplicateReport.severity,
          description: duplicateReport.description,
          photo_url: duplicateReport.photo_url,
          report_count: duplicateReport.report_count,
          status: duplicateReport.status,
          event_type: 'REPORT_INCREMENTED',
        };
        publishToMqtt(MQTT_TOPIC, mqttPayload);

        return res.status(200).json({
          success: true,
          is_duplicate: true,
          message: `Laporan serupa terdeteksi dalam radius ${Math.round(minDistance)}m. Dukungan Anda ditambahkan ke ${duplicateReport.short_code}!`,
          data: duplicateReport,
        });
      }

      const reportId = client_report_id || uuidv7();
      const shortCode = generateShortCode();
      const newReport = {
        id: reportId,
        short_code: shortCode,
        device_id: device_id,
        latitude: lat,
        longitude: lon,
        address: address,
        severity: severity,
        description: description,
        photo_url: photoUrl,
        status: 'menunggu',
        report_count: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      inMemoryReports.unshift(newReport);

      const mqttPayload = {
        report_id: newReport.id,
        short_code: newReport.short_code,
        device_id: device_id,
        timestamp: newReport.created_at,
        latitude: newReport.latitude,
        longitude: newReport.longitude,
        severity: newReport.severity,
        description: newReport.description,
        photo_url: newReport.photo_url,
        report_count: newReport.report_count,
        status: newReport.status,
        event_type: 'NEW_REPORT',
      };
      publishToMqtt(MQTT_TOPIC, mqttPayload);

      return res.status(201).json({
        success: true,
        is_duplicate: false,
        message: 'Laporan kerusakan jalan baru berhasil dibuat!',
        data: newReport,
      });
    }
  } catch (error) {
    console.error('Error saat memproses laporan:', error);
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan pada server saat memproses laporan.',
      error: error.message,
    });
  }
});

/**
 * 3. GET /api/reports - Daftar Semua Laporan
 * Digunakan untuk:
 * - Peta Web Leaflet saat awal dibuka (Historical & Active Points)
 * - Aplikasi Mobile (Riwayat "Laporan Saya" berdasarkan ?device_id=...)
 */
app.get('/api/reports', async (req, res) => {
  try {
    const { device_id, status, limit = 100 } = req.query;

    if (isDbConnected && pool) {
      let query = 'SELECT * FROM reports';
      const conditions = [];
      const params = [];

      if (device_id) {
        params.push(device_id);
        conditions.push(`device_id = $${params.length}`);
      }

      if (status) {
        params.push(status);
        conditions.push(`status = $${params.length}`);
      }

      if (conditions.length > 0) {
        query += ' WHERE ' + conditions.join(' AND ');
      }

      query += ` ORDER BY updated_at DESC LIMIT $${params.length + 1}`;
      params.push(parseInt(limit, 10));

      const result = await pool.query(query, params);
      return res.json({
        success: true,
        count: result.rows.length,
        data: result.rows,
      });
    } else {
      // In-memory filter
      let filtered = [...inMemoryReports];
      if (device_id) {
        filtered = filtered.filter((r) => r.device_id === device_id);
      }
      if (status) {
        filtered = filtered.filter((r) => r.status === status);
      }
      filtered = filtered.slice(0, parseInt(limit, 10));

      return res.json({
        success: true,
        count: filtered.length,
        data: filtered,
      });
    }
  } catch (error) {
    console.error('Error mengambil data laporan:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil data laporan.',
      error: error.message,
    });
  }
});

/**
 * 4. GET /api/reports/:id - Detail Laporan berdasarkan ID atau Short Code
 */
app.get('/api/reports/:id', async (req, res) => {
  try {
    const { id } = req.params;

    if (isDbConnected && pool) {
      const result = await pool.query(
        'SELECT * FROM reports WHERE id = $1 OR short_code = $1 LIMIT 1',
        [id]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Laporan tidak ditemukan' });
      }
      return res.json({ success: true, data: result.rows[0] });
    } else {
      const report = inMemoryReports.find((r) => r.id === id || r.short_code === id);
      if (!report) {
        return res.status(404).json({ success: false, message: 'Laporan tidak ditemukan' });
      }
      return res.json({ success: true, data: report });
    }
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * 5. PATCH /api/reports/:id/status - Update Status Laporan (Admin / Petugas)
 * Status: 'menunggu' -> 'diproses' -> 'selesai'
 */
app.patch('/api/reports/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!['menunggu', 'diproses', 'selesai'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Status harus bernilai: menunggu, diproses, atau selesai',
      });
    }

    let updatedReport = null;

    if (isDbConnected && pool) {
      const result = await pool.query(
        `UPDATE reports SET status = $1, updated_at = NOW() WHERE id = $2 OR short_code = $2 RETURNING *`,
        [status, id]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Laporan tidak ditemukan' });
      }
      updatedReport = result.rows[0];
    } else {
      const report = inMemoryReports.find((r) => r.id === id || r.short_code === id);
      if (!report) {
        return res.status(404).json({ success: false, message: 'Laporan tidak ditemukan' });
      }
      report.status = status;
      report.updated_at = new Date().toISOString();
      updatedReport = report;
    }

    // Publish event perubahan status ke MQTT
    publishToMqtt(MQTT_TOPIC, {
      report_id: updatedReport.id,
      short_code: updatedReport.short_code,
      status: updatedReport.status,
      timestamp: updatedReport.updated_at,
      event_type: 'STATUS_UPDATED',
    });

    return res.json({
      success: true,
      message: `Status laporan berhasil diperbarui menjadi ${status}`,
      data: updatedReport,
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * 6. GET /api/app-update - Endpoint Pemeriksaan Pembaruan Aplikasi Mobile (OTA)
 */
app.get('/api/app-update', (req, res) => {
  const clientVersion = req.query.version || '1.0.0';
  const clientCode = parseInt(req.query.version_code || '1', 10);

  const LATEST_VERSION = '1.0.1';
  const LATEST_VERSION_CODE = 2;
  const hasUpdate = LATEST_VERSION_CODE > clientCode;

  return res.json({
    success: true,
    has_update: hasUpdate,
    latest_version: LATEST_VERSION,
    version_code: LATEST_VERSION_CODE,
    current_version: clientVersion,
    is_mandatory: false,
    release_notes: '• Perbaikan stabilitas beranda (anti-layar putih)\n• Penambahan fitur pembaruan langsung (In-App Auto Update)\n• Desain modern segmented filter GIS baru\n• Peningkatan keandalan koneksi MQTT & PostGIS',
    download_url: 'https://github.com/idosiregar24/cekJalan/raw/main/release/cekjalan-release.apk',
    direct_apk_url: `${SERVER_BASE_URL}/api/app-update/download`,
    file_size_bytes: 54498972,
    published_at: new Date().toISOString(),
  });
});

/**
 * 7. GET /api/app-update/download - Unduh Berkas APK Rilis Langsung
 */
app.get('/api/app-update/download', (req, res) => {
  const candidatePaths = [
    path.join(__dirname, 'release/cekjalan-release.apk'),
    path.join(__dirname, '../release/cekjalan-release.apk'),
    '/app/release/cekjalan-release.apk',
  ];

  for (const apkPath of candidatePaths) {
    if (fs.existsSync(apkPath)) {
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', 'attachment; filename="cekjalan-release.apk"');
      return res.sendFile(apkPath);
    }
  }

  // Fallback: Arahkan langsung ke repositori GitHub raw release
  return res.redirect('https://github.com/idosiregar24/cekJalan/raw/main/release/cekjalan-release.apk');
});

// --------------------------------------------------------------------
// Jalankan Server
// --------------------------------------------------------------------
app.listen(PORT, HOST, () => {
  console.log(`====================================================`);
  console.log(`🚀 CekJalan Backend Service aktif di http://${HOST}:${PORT}`);
  console.log(`📡 Broker MQTT: ${MQTT_BROKER_URL} (Topik: ${MQTT_TOPIC})`);
  console.log(`📍 Endpoint Unggah & Lapor: POST /api/reports`);
  console.log(`🌐 Endpoint Daftar Laporan: GET /api/reports`);
  console.log(`🩺 Endpoint Cek Koneksi:   GET /api/health`);
  console.log(`====================================================`);
});
