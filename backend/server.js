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
const http = require('http');
const https = require('https');
const crypto = require('crypto');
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
const MQTT_GPS_TOPIC = process.env.MQTT_GPS_TOPIC || 'gps/bs708/data';
let latestPiStreamUrl = process.env.PI_STREAM_URL || 'http://192.168.137.105:8081/stream.mjpg';
const YOLO_SERVICE_URL = (process.env.YOLO_SERVICE_URL || 'http://172.24.0.1:5050').replace(/\/+$/, '');
const YOLO_FALLBACK_URLS = process.env.YOLO_SERVICE_URL
  ? [YOLO_SERVICE_URL]
  : Array.from(new Set([YOLO_SERVICE_URL, 'http://host.docker.internal:5050', 'http://127.0.0.1:5050']));
const YOLO_TIMEOUT_MS = parseInt(process.env.YOLO_TIMEOUT_MS || '20000', 10);

// Konfigurasi Autentikasi Dashboard Web
const DASHBOARD_ADMIN_EMAIL = (process.env.DASHBOARD_ADMIN_EMAIL || 'cekjalan@gmail.com').trim().toLowerCase();
const DASHBOARD_ADMIN_PASSWORD = process.env.DASHBOARD_ADMIN_PASSWORD || 'Asdfg123@#';
const DASHBOARD_ADMIN_NAME = process.env.DASHBOARD_ADMIN_NAME || 'Admin CekJalan';
const AUTH_JWT_SECRET =
  process.env.AUTH_JWT_SECRET || 'cekjalan-dashboard-secret-key-change-in-production';
const AUTH_TOKEN_TTL_HOURS = parseInt(process.env.AUTH_TOKEN_TTL_HOURS || '24', 10);
const AUTH_REMEMBER_TTL_HOURS = parseInt(process.env.AUTH_REMEMBER_TTL_HOURS || '168', 10); // 7 hari
const LOGIN_MAX_ATTEMPTS = parseInt(process.env.LOGIN_MAX_ATTEMPTS || '15', 10);
const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 menit

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, originalHex] = parts;
  const derived = crypto.scryptSync(String(password), salt, 64);
  const originalBuf = Buffer.from(originalHex, 'hex');
  if (derived.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derived, originalBuf);
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(str) {
  const normalized = String(str).replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64').toString('utf8');
}

const revokedTokens = new Map(); // jti -> expMs

function pruneRevokedTokens() {
  const now = Date.now();
  for (const [jti, expMs] of revokedTokens.entries()) {
    if (expMs <= now) {
      revokedTokens.delete(jti);
    }
  }
}

function signAuthToken(user, rememberMe = false) {
  const nowSec = Math.floor(Date.now() / 1000);
  const ttlHours = rememberMe ? AUTH_REMEMBER_TTL_HOURS : AUTH_TOKEN_TTL_HOURS;
  const expSec = nowSec + ttlHours * 3600;
  const jti = uuidv4();

  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      iat: nowSec,
      exp: expSec,
      jti,
    })
  );
  const signingInput = `${header}.${payload}`;
  const signature = base64UrlEncode(
    crypto.createHmac('sha256', AUTH_JWT_SECRET).update(signingInput).digest()
  );

  return {
    token: `${signingInput}.${signature}`,
    expiresAt: new Date(expSec * 1000).toISOString(),
  };
}

function verifyAuthToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  const signingInput = `${headerB64}.${payloadB64}`;
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', AUTH_JWT_SECRET).update(signingInput).digest()
  );

  const sigBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(base64UrlDecode(payloadB64));
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp <= nowSec) {
      return null;
    }
    if (payload.jti && revokedTokens.has(payload.jti)) {
      return null;
    }
    return payload;
  } catch (_err) {
    return null;
  }
}

function extractBearerToken(req) {
  const authHeader = req.headers.authorization || '';
  if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

const loginAttemptsByIp = new Map();

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function isLoginRateLimited(ip) {
  const now = Date.now();
  const attempts = (loginAttemptsByIp.get(ip) || []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  loginAttemptsByIp.set(ip, attempts);
  return attempts.length >= LOGIN_MAX_ATTEMPTS;
}

function recordFailedLogin(ip) {
  const now = Date.now();
  const attempts = (loginAttemptsByIp.get(ip) || []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  attempts.push(now);
  loginAttemptsByIp.set(ip, attempts);
}

function clearLoginFailures(ip) {
  loginAttemptsByIp.delete(ip);
}

function requireDashboardAuth(req, res, next) {
  const token = extractBearerToken(req);
  const payload = verifyAuthToken(token);
  if (!payload) {
    return res.status(401).json({
      success: false,
      message: 'Sesi tidak valid atau telah berakhir. Silakan login kembali.',
    });
  }
  req.user = {
    id: payload.sub,
    email: payload.email,
    name: payload.name,
    role: payload.role,
    jti: payload.jti,
    exp: payload.exp,
  };
  return next();
}

// Pastikan folder uploads tersedia
const UPLOADS_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// --------------------------------------------------------------------
// Middleware
// --------------------------------------------------------------------
app.use(cors());
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));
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
  mqttClient.subscribe(MQTT_GPS_TOPIC, (err) => {
    if (!err) {
      console.log(`[MQTT] Subscribe telemetry GPS: ${MQTT_GPS_TOPIC}`);
    }
  });
});

mqttClient.on('message', (topic, message) => {
  if (topic === MQTT_GPS_TOPIC) {
    try {
      const parsed = JSON.parse(message.toString());
      if (parsed && typeof parsed.stream_url === 'string' && /^https?:\/\//i.test(parsed.stream_url)) {
        latestPiStreamUrl = parsed.stream_url;
      }
    } catch (_e) {
      // Abaikan payload non-JSON
    }
  }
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
let hasPostGis = false;
let isDashboardUsersReady = false;
let ensureDashboardUsersPromise = null;
const inMemoryReports = []; // Fallback in-memory jika PostgreSQL tidak aktif
const inMemoryUsers = [
  {
    id: 'admin-default-1',
    email: DASHBOARD_ADMIN_EMAIL,
    password_hash: hashPassword(DASHBOARD_ADMIN_PASSWORD),
    name: DASHBOARD_ADMIN_NAME,
    role: 'admin',
    created_at: new Date().toISOString(),
  },
];

async function ensureDashboardUsersTable() {
  if (!pool) return;
  if (isDashboardUsersReady) return;
  if (ensureDashboardUsersPromise) {
    return ensureDashboardUsersPromise;
  }

  ensureDashboardUsersPromise = (async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS dashboard_users (
        id VARCHAR(64) PRIMARY KEY,
        email VARCHAR(255) NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        name VARCHAR(120) NOT NULL DEFAULT 'Admin CekJalan',
        role VARCHAR(32) NOT NULL DEFAULT 'admin',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await pool.query(
      `INSERT INTO dashboard_users (id, email, password_hash, name, role)
       VALUES ($1, $2, $3, $4, 'admin')
       ON CONFLICT (email) DO NOTHING`,
      ['admin-default-1', DASHBOARD_ADMIN_EMAIL, hashPassword(DASHBOARD_ADMIN_PASSWORD), DASHBOARD_ADMIN_NAME]
    );
    isDashboardUsersReady = true;
    console.log(`[AUTH] Akun admin dashboard siap (${DASHBOARD_ADMIN_EMAIL})`);
  })();

  try {
    await ensureDashboardUsersPromise;
  } finally {
    ensureDashboardUsersPromise = null;
  }
}

async function findDashboardUserByEmail(email) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail) return null;

  if (isDbConnected && pool) {
    if (!isDashboardUsersReady) {
      await ensureDashboardUsersTable();
    }
    try {
      const result = await pool.query(
        'SELECT id, email, password_hash, name, role, created_at FROM dashboard_users WHERE LOWER(email) = $1 LIMIT 1',
        [normalizedEmail]
      );
      if (result.rows.length > 0) {
        return result.rows[0];
      }
    } catch (err) {
      if (err && err.code === '42P01') {
        isDashboardUsersReady = false;
        await ensureDashboardUsersTable();
        const retryResult = await pool.query(
          'SELECT id, email, password_hash, name, role, created_at FROM dashboard_users WHERE LOWER(email) = $1 LIMIT 1',
          [normalizedEmail]
        );
        if (retryResult.rows.length > 0) {
          return retryResult.rows[0];
        }
      } else {
        throw err;
      }
    }
  }
  return inMemoryUsers.find((u) => u.email.toLowerCase() === normalizedEmail) || null;
}

async function initDatabase() {
  if (!process.env.DATABASE_URL) return;
  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 3000,
  });

  try {
    await pool.query('SELECT NOW()');
    isDbConnected = true;

    try {
      const pgis = await pool.query('SELECT PostGIS_Version()');
      hasPostGis = true;
      console.log(`[DATABASE] Terhubung ke PostgreSQL + PostGIS (${pgis.rows[0].postgis_version})`);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS reports (
          id VARCHAR(64) PRIMARY KEY,
          short_code VARCHAR(16) NOT NULL UNIQUE,
          device_id VARCHAR(64) NOT NULL,
          latitude DOUBLE PRECISION NOT NULL,
          longitude DOUBLE PRECISION NOT NULL,
          geom geometry(Point, 4326) NOT NULL,
          address TEXT,
          severity VARCHAR(20) NOT NULL DEFAULT 'sedang',
          description TEXT,
          photo_url TEXT,
          status VARCHAR(20) NOT NULL DEFAULT 'menunggu',
          report_count INTEGER NOT NULL DEFAULT 1,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_reports_geom ON reports USING GIST (geom);
        CREATE TABLE IF NOT EXISTS report_logs (
          id BIGSERIAL PRIMARY KEY,
          report_id VARCHAR(64) NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
          device_id VARCHAR(64) NOT NULL,
          action VARCHAR(32) NOT NULL,
          ip_address VARCHAR(45),
          user_agent TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await ensureDashboardUsersTable();
    } catch (_postgisErr) {
      hasPostGis = false;
      console.log('[DATABASE] Terhubung ke PostgreSQL (mode Haversine tanpa ekstensi PostGIS).');
      await pool.query(`
        CREATE TABLE IF NOT EXISTS reports (
          id VARCHAR(64) PRIMARY KEY,
          short_code VARCHAR(16) NOT NULL UNIQUE,
          device_id VARCHAR(64) NOT NULL,
          latitude DOUBLE PRECISION NOT NULL,
          longitude DOUBLE PRECISION NOT NULL,
          address TEXT,
          severity VARCHAR(20) NOT NULL DEFAULT 'sedang',
          description TEXT,
          photo_url TEXT,
          status VARCHAR(20) NOT NULL DEFAULT 'menunggu',
          report_count INTEGER NOT NULL DEFAULT 1,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);
        CREATE INDEX IF NOT EXISTS idx_reports_updated_at ON reports(updated_at DESC);
        CREATE TABLE IF NOT EXISTS report_logs (
          id BIGSERIAL PRIMARY KEY,
          report_id VARCHAR(64) NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
          device_id VARCHAR(64) NOT NULL,
          action VARCHAR(32) NOT NULL,
          ip_address VARCHAR(45),
          user_agent TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await ensureDashboardUsersTable();
    }
  } catch (err) {
    console.warn(`[DATABASE] Tidak dapat terhubung ke PostgreSQL: ${err.message}`);
    console.warn('[DATABASE] Sistem otomatis beralih ke Standalone Mode (In-Memory Geofencing)!');
    isDbConnected = false;
    hasPostGis = false;
  }
}

initDatabase();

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
  const ext = path.extname(file.originalname || '').toLowerCase();
  const isImageExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext);
  if (
    (file.mimetype && file.mimetype.startsWith('image/')) ||
    (file.mimetype === 'application/octet-stream' && isImageExt)
  ) {
    cb(null, true);
  } else {
    const err = new Error('Hanya file gambar (JPEG/PNG) yang diperbolehkan!');
    err.statusCode = 400;
    cb(err, false);
  }
};

const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // Maks 15MB
const MAX_PATROL_REPORTS_PER_HOUR = parseInt(process.env.MAX_PATROL_REPORTS_PER_HOUR || '120', 10);

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: { fileSize: MAX_IMAGE_BYTES },
});

const analyzeUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter: fileFilter,
  limits: { fileSize: MAX_IMAGE_BYTES },
});

/**
 * Validasi dan simpan gambar Base64 (raw atau data URI) ke folder uploads.
 * Mengembalikan nama file tersimpan, atau null jika tidak ada payload Base64.
 */
function saveBase64Image(base64Input) {
  if (!base64Input || typeof base64Input !== 'string') {
    return null;
  }

  let rawData = base64Input.trim();
  const dataUriMatch = rawData.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([\s\S]+)$/i);
  if (dataUriMatch) {
    rawData = dataUriMatch[2].trim();
  }

  // Bersihkan whitespace/newline pada string Base64
  rawData = rawData.replace(/\s+/g, '');
  if (!rawData) {
    return null;
  }

  const buffer = Buffer.from(rawData, 'base64');
  if (!buffer || buffer.length === 0) {
    const err = new Error('Data Base64 gambar kosong atau tidak valid.');
    err.statusCode = 400;
    throw err;
  }

  if (buffer.length > MAX_IMAGE_BYTES) {
    const err = new Error('Ukuran gambar Base64 melebihi batas maksimal 15MB.');
    err.statusCode = 400;
    throw err;
  }

  // Deteksi ekstensi dari magic bytes agar aman dari file non-gambar
  let ext = null;
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    ext = '.jpg';
  } else if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    ext = '.png';
  } else if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    ext = '.webp';
  }

  if (!ext) {
    const err = new Error('Format gambar Base64 harus berupa JPEG, PNG, atau WEBP yang valid.');
    err.statusCode = 400;
    throw err;
  }

  const uniqueName = `report_${Date.now()}_${Math.random().toString(36).substring(2, 7)}${ext}`;
  const fullPath = path.join(UPLOADS_DIR, uniqueName);
  fs.writeFileSync(fullPath, buffer);
  return uniqueName;
}

function buildPhotoUrl(req, filename) {
  if (!filename) return '';
  const configured = process.env.SERVER_BASE_URL;
  if (configured && !configured.includes('localhost') && !configured.includes('127.0.0.1')) {
    return `${configured.replace(/\/+$/, '')}/uploads/${filename}`;
  }
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
  const host = req.get('host');
  if (host) {
    return `${proto}://${host}/uploads/${filename}`;
  }
  return `${SERVER_BASE_URL.replace(/\/+$/, '')}/uploads/${filename}`;
}

// --------------------------------------------------------------------
// In-Memory Rate Limiting per device_id (Warga: 5/jam, Patroli Pi: 120/jam)
// --------------------------------------------------------------------
const deviceReportTimestamps = new Map();

function isPatrolDevice(deviceId, body = {}) {
  const idLower = String(deviceId || '').toLowerCase();
  return (
    idLower.startsWith('raspberrypi') ||
    body.device_type === 'patrol' ||
    body.source === 'raspberrypi'
  );
}

function checkRateLimit(deviceId, maxLimit = MAX_REPORTS_PER_HOUR) {
  const now = Date.now();
  const windowMs = 60 * 60 * 1000; // 1 Jam
  let timestamps = deviceReportTimestamps.get(deviceId) || [];

  // Filter hanya timestamp dalam 1 jam terakhir
  timestamps = timestamps.filter((t) => now - t < windowMs);

  if (timestamps.length >= maxLimit) {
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

// Helper Reverse Geocoding (OpenStreetMap Nominatim + cache grid ~11m)
const geocodeCache = new Map();

async function resolveAddress(lat, lon, rawAddress) {
  const trimmed = String(rawAddress || '').trim();
  const isGeneric =
    !trimmed ||
    trimmed.startsWith('Patroli AI') ||
    trimmed.toLowerCase() === 'lokasi jalan publik';
  if (!isGeneric) {
    return trimmed;
  }

  const cacheKey = `${lat.toFixed(4)}_${lon.toFixed(4)}`;
  if (geocodeCache.has(cacheKey)) {
    return geocodeCache.get(cacheKey);
  }

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&zoom=17&addressdetails=1`;
    const resp = await fetch(url, {
      headers: {
        'User-Agent': 'CekJalan/1.0 (road-damage-monitoring)',
        'Accept-Language': 'id,en',
      },
      signal: AbortSignal.timeout(2500),
    });
    if (resp.ok) {
      const json = await resp.json();
      const addr = json.address || {};
      const road = addr.road || addr.pedestrian || addr.residential || addr.neighbourhood || addr.suburb;
      const district = addr.city_district || addr.suburb || addr.village;
      const city = addr.city || addr.town || addr.county;
      const parts = [road, district, city].filter((v, idx, arr) => v && arr.indexOf(v) === idx);
      if (parts.length > 0) {
        const resolved = parts.join(', ');
        if (geocodeCache.size >= 2000) {
          const firstKey = geocodeCache.keys().next().value;
          geocodeCache.delete(firstKey);
        }
        geocodeCache.set(cacheKey, resolved);
        return resolved;
      }
    }
  } catch (_e) {
    // Fallback diam-diam jika Nominatim timeout/offline
  }
  return trimmed || 'Lokasi jalan publik';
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

/**
 * Panggil layanan YOLO NCNN Home Server dengan fallback host otomatis bila YOLO_SERVICE_URL tidak di-override.
 */
async function fetchYoloService(endpointPath, init = {}, timeoutMs = YOLO_TIMEOUT_MS) {
  let lastError = null;
  for (const baseUrl of YOLO_FALLBACK_URLS) {
    try {
      const resp = await fetch(`${baseUrl}${endpointPath}`, {
        ...init,
        signal: AbortSignal.timeout(timeoutMs),
      });
      return { resp, baseUrl };
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('Layanan YOLO tidak dapat dihubungi');
}

function decodeBase64ImageBuffer(base64Input) {
  if (!base64Input || typeof base64Input !== 'string') {
    return null;
  }
  let rawData = base64Input.trim();
  const dataUriMatch = rawData.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([\s\S]+)$/i);
  if (dataUriMatch) {
    rawData = dataUriMatch[2].trim();
  }
  rawData = rawData.replace(/\s+/g, '');
  if (!rawData) return null;
  const buffer = Buffer.from(rawData, 'base64');
  if (!buffer || buffer.length === 0) {
    const err = new Error('Data Base64 gambar kosong atau tidak valid.');
    err.statusCode = 400;
    throw err;
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    const err = new Error('Ukuran gambar Base64 melebihi batas maksimal 15MB.');
    err.statusCode = 400;
    throw err;
  }
  return buffer;
}

/**
 * Jalankan inferensi YOLO pada buffer gambar mentah tanpa menulis file ke uploads/.
 */
async function analyzeImageBufferWithYolo(buffer, { annotate = true, conf } = {}) {
  if (!buffer || buffer.length === 0) return null;

  try {
    const payload = {
      image_base64: buffer.toString('base64'),
      annotate: Boolean(annotate),
    };
    if (conf !== undefined && conf !== null && !Number.isNaN(Number(conf))) {
      payload.conf = Number(conf);
    }

    const { resp, baseUrl } = await fetchYoloService('/detect-base64', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!resp.ok) {
      console.warn(`[YOLO] Service (${baseUrl}) merespons HTTP ${resp.status}`);
      return null;
    }

    const result = await resp.json();
    if (!result || !result.success) return null;

    return {
      detected: Boolean(result.detected),
      detection_count: result.detection_count || 0,
      severity: result.severity || null,
      description: result.description || '',
      detections: Array.isArray(result.detections) ? result.detections : [],
      inference_ms: result.inference_ms || null,
      model: result.model || 'best_ncnn_model',
      annotated_base64: result.annotated_base64 || null,
    };
  } catch (err) {
    console.warn(`[YOLO] Gagal memanggil layanan inferensi (${YOLO_SERVICE_URL}): ${err.message}`);
    return null;
  }
}

/**
 * Jalankan inferensi YOLO untuk file foto laporan yang tersimpan di uploads/,
 * dan timpa file dengan versi ber-bounding box jika kerusakan terdeteksi.
 */
async function analyzePhotoWithYolo(filename) {
  if (!filename) return null;
  const fullPath = path.join(UPLOADS_DIR, filename);
  if (!fs.existsSync(fullPath)) return null;

  try {
    const buffer = fs.readFileSync(fullPath);
    const result = await analyzeImageBufferWithYolo(buffer, { annotate: true });
    if (!result) return null;

    if (result.detected && result.annotated_base64) {
      const annotatedBuf = Buffer.from(result.annotated_base64, 'base64');
      if (annotatedBuf.length > 0) {
        fs.writeFileSync(fullPath, annotatedBuf);
      }
    }

    return {
      detected: result.detected,
      detection_count: result.detection_count,
      severity: result.severity,
      description: result.description,
      detections: result.detections,
      inference_ms: result.inference_ms,
      model: result.model,
    };
  } catch (err) {
    console.warn(`[YOLO] Gagal memproses foto ${filename}: ${err.message}`);
    return null;
  }
}

// --------------------------------------------------------------------
// API ROUTES - AUTENTIKASI DASHBOARD WEB
// --------------------------------------------------------------------

/**
 * POST /api/auth/login - Autentikasi Operator / Admin Dashboard Web
 */
app.post('/api/auth/login', async (req, res) => {
  try {
    const clientIp = getClientIp(req);
    if (isLoginRateLimited(clientIp)) {
      return res.status(429).json({
        success: false,
        message: 'Terlalu banyak percobaan login gagal. Silakan coba lagi dalam 15 menit.',
      });
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const rememberMe = Boolean(req.body?.rememberMe);

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email dan kata sandi wajib diisi.',
      });
    }

    const user = await findDashboardUserByEmail(email);
    if (!user || !verifyPassword(password, user.password_hash)) {
      recordFailedLogin(clientIp);
      return res.status(401).json({
        success: false,
        message: 'Email atau kata sandi salah.',
      });
    }

    clearLoginFailures(clientIp);
    const { token, expiresAt } = signAuthToken(user, rememberMe);

    return res.json({
      success: true,
      message: 'Login berhasil.',
      token,
      expiresAt,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    });
  } catch (error) {
    console.error('[AUTH] Error saat login:', error);
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan pada server saat memproses login.',
    });
  }
});

/**
 * GET /api/auth/me - Verifikasi Sesi Token Dashboard Web
 */
app.get('/api/auth/me', requireDashboardAuth, (req, res) => {
  return res.json({
    success: true,
    user: {
      id: req.user.id,
      email: req.user.email,
      name: req.user.name,
      role: req.user.role,
    },
  });
});

/**
 * POST /api/auth/logout - Akhiri Sesi & Cabut Token
 */
app.post('/api/auth/logout', (req, res) => {
  pruneRevokedTokens();
  const token = extractBearerToken(req);
  const payload = verifyAuthToken(token);
  if (payload && payload.jti && payload.exp) {
    revokedTokens.set(payload.jti, payload.exp * 1000);
  }
  return res.json({
    success: true,
    message: 'Berhasil keluar dari sesi dashboard.',
  });
});

// --------------------------------------------------------------------
// API ROUTES
// --------------------------------------------------------------------

/**
 * 1. Health Check Endpoint
 * Digunakan untuk tombol "Tes Koneksi" di Modal Konfigurasi Mobile & Web Dashboard
 */
app.get('/api/health', async (req, res) => {
  let yoloStatus = { connected: false, url: YOLO_SERVICE_URL };
  try {
    const { resp, baseUrl } = await fetchYoloService('/health', { method: 'GET' }, 2000);
    if (resp.ok) {
      const yJson = await resp.json();
      yoloStatus = {
        connected: Boolean(yJson.ok),
        url: baseUrl,
        service: yJson.service,
        model_dir: yJson.model_dir,
        imgsz: yJson.imgsz,
        confidence: yJson.confidence,
        classes: yJson.classes,
      };
    }
  } catch (_e) {
    // Abaikan jika YOLO service sedang offline
  }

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
      mode: isDbConnected
        ? (hasPostGis ? 'PostgreSQL/PostGIS' : 'PostgreSQL (Haversine Spatial)')
        : 'Standalone In-Memory Geofencing',
    },
    yolo: yoloStatus,
    version: '1.0.0',
  });
});

/**
 * 1b. POST /api/analyze (alias POST /api/detect)
 * Memproses foto jalan langsung di Home Server (model NCNN YOLO) tanpa membuat laporan,
 * digunakan oleh aplikasi mobile tepat setelah mengambil foto maupun oleh klien eksternal.
 */
async function handleAnalyzePhoto(req, res) {
  try {
    const uploadedFile =
      (req.files && ((req.files.photo && req.files.photo[0]) || (req.files.file && req.files.file[0]))) ||
      req.file ||
      null;

    let imageBuffer = null;
    if (uploadedFile && uploadedFile.buffer) {
      imageBuffer = uploadedFile.buffer;
    } else {
      const base64Payload = req.body && (req.body.image_base64 || req.body.photo_base64);
      if (base64Payload) {
        imageBuffer = decodeBase64ImageBuffer(base64Payload);
      }
    }

    if (!imageBuffer || imageBuffer.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Foto wajib dikirim via field multipart "photo"/"file" atau JSON "image_base64".',
      });
    }

    const annotateRaw = req.body ? req.body.annotate : undefined;
    const annotate = annotateRaw === undefined ? true : String(annotateRaw).toLowerCase() !== 'false';
    const confRaw = req.body ? req.body.conf : undefined;
    const conf = confRaw !== undefined && confRaw !== '' ? parseFloat(confRaw) : undefined;

    const result = await analyzeImageBufferWithYolo(imageBuffer, { annotate, conf });
    if (!result) {
      return res.status(503).json({
        success: false,
        message: 'Layanan AI YOLO di Home Server sedang tidak tersedia atau timeout.',
      });
    }

    return res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error('Error saat analisis foto AI:', error);
    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      success: false,
      message: statusCode === 400 ? error.message : 'Gagal menganalisis foto di server.',
      error: error.message,
    });
  }
}

const analyzeUploadMiddleware = analyzeUpload.fields([
  { name: 'photo', maxCount: 1 },
  { name: 'file', maxCount: 1 },
]);
app.post('/api/analyze', analyzeUploadMiddleware, handleAnalyzePhoto);
app.post('/api/detect', analyzeUploadMiddleware, handleAnalyzePhoto);

/**
 * 2. POST /api/reports - Buat atau Gabungkan Laporan Jalan Rusak
 * Mendukung multipart/form-data (foto kamera) maupun JSON Base64 (photo_base64 / image_base64)
 */
app.post('/api/reports', upload.single('photo'), async (req, res) => {
  let savedBase64Filename = null;
  try {
    const {
      device_id,
      latitude,
      longitude,
      severity = 'sedang',
      description = '',
      address = '',
      client_report_id,
      photo_base64,
      image_base64,
      stream_url,
      severity_override,
      skip_yolo,
    } = req.body;

    if (typeof stream_url === 'string' && /^https?:\/\//i.test(stream_url)) {
      latestPiStreamUrl = stream_url;
    }

    if (!device_id || latitude === undefined || longitude === undefined) {
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(400).json({
        success: false,
        message: 'device_id, latitude, dan longitude wajib diisi.',
      });
    }

    const lat = parseFloat(latitude);
    const lon = parseFloat(longitude);

    if (isNaN(lat) || isNaN(lon)) {
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(400).json({
        success: false,
        message: 'Koordinat latitude atau longitude tidak valid.',
      });
    }

    // A. Validasi Rate Limit (Warga: 5/jam, Unit Patroli Raspberry Pi: 120/jam)
    const effectiveLimit = isPatrolDevice(device_id, req.body)
      ? MAX_PATROL_REPORTS_PER_HOUR
      : MAX_REPORTS_PER_HOUR;

    if (!checkRateLimit(device_id, effectiveLimit)) {
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path); // Hapus foto jika melanggar batas
      }
      return res.status(429).json({
        success: false,
        message: `Batas pengiriman laporan tercapai (maksimal ${effectiveLimit} laporan per jam per perangkat). Silakan coba lagi nanti.`,
      });
    }

    // Tentukan URL foto (prioritaskan multipart req.file, lalu photo_base64 / image_base64)
    let photoUrl = '';
    let savedFilename = null;
    if (req.file) {
      savedFilename = req.file.filename;
      photoUrl = buildPhotoUrl(req, savedFilename);
    } else {
      const base64Payload = photo_base64 || image_base64;
      if (base64Payload) {
        savedBase64Filename = saveBase64Image(base64Payload);
        if (savedBase64Filename) {
          savedFilename = savedBase64Filename;
          photoUrl = buildPhotoUrl(req, savedFilename);
        }
      }
    }

    // Jalankan inferensi AI YOLO di Home Server untuk foto unggahan aplikasi mobile/warga
    let aiDetection = null;
    let effectiveSeverity = severity;
    let effectiveDescription = String(description || '').trim();
    const isSeverityOverridden = String(severity_override || '').toLowerCase() === 'true';
    const shouldSkipYolo = String(skip_yolo || '').toLowerCase() === 'true';

    if (savedFilename && !shouldSkipYolo && !isPatrolDevice(device_id, req.body)) {
      aiDetection = await analyzePhotoWithYolo(savedFilename);
      if (aiDetection && aiDetection.detected) {
        if (!isSeverityOverridden && aiDetection.severity) {
          effectiveSeverity = aiDetection.severity;
        }
        if (aiDetection.description && !effectiveDescription.includes('Deteksi otomatis AI YOLO')) {
          effectiveDescription = effectiveDescription
            ? `${effectiveDescription} | ${aiDetection.description}`
            : aiDetection.description;
        }
      } else if (aiDetection && !aiDetection.detected && !effectiveDescription) {
        effectiveDescription = aiDetection.description;
      }
    }

    const resolvedAddress = await resolveAddress(lat, lon, address);
    const normalizedSeverity = ['ringan', 'sedang', 'berat'].includes(String(effectiveSeverity).toLowerCase())
      ? String(effectiveSeverity).toLowerCase()
      : 'sedang';

    // B. Logika Spasial Deteksi Duplikat (Radius 10 Meter)
    if (isDbConnected && pool) {
      let existing = null;
      if (hasPostGis) {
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
        if (dedupResult.rows.length > 0) existing = dedupResult.rows[0];
      } else {
        const activeRows = await pool.query(
          `SELECT id, short_code, device_id, latitude, longitude, address, severity, description,
                  photo_url, status, report_count, created_at, updated_at
           FROM reports
           WHERE status != 'selesai'`
        );
        let minDistance = 999999;
        for (const row of activeRows.rows) {
          const dist = calculateDistanceMeters(lat, lon, row.latitude, row.longitude);
          if (dist <= DEDUP_RADIUS && dist < minDistance) {
            minDistance = dist;
            existing = { ...row, distance_meters: dist };
          }
        }
      }

      if (existing) {
        // --- DUPLIKASI DITEMUKAN: Gabungkan laporan & naikkan report_count (+1) ---
        const updateQuery = `
          UPDATE reports
          SET report_count = report_count + 1,
              updated_at = NOW(),
              address = COALESCE(NULLIF($3, ''), address),
              photo_url = COALESCE(NULLIF($2, ''), photo_url)
          WHERE id = $1
          RETURNING *;
        `;
        const updatedRes = await pool.query(updateQuery, [existing.id, photoUrl, resolvedAddress]);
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
          address: updatedReport.address,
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
          ai_detection: aiDetection,
          data: updatedReport,
        });
      }

      // --- TIDAK ADA DUPLIKASI: Buat baris laporan baru ---
      const reportId = client_report_id || uuidv7();
      const shortCode = generateShortCode();

      const insertRes = hasPostGis
        ? await pool.query(
            `INSERT INTO reports (id, short_code, device_id, latitude, longitude, geom, address, severity, description, photo_url, status, report_count, created_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, ST_SetSRID(ST_MakePoint($5, $4), 4326), $6, $7, $8, $9, 'menunggu', 1, NOW(), NOW())
             RETURNING *;`,
            [reportId, shortCode, device_id, lat, lon, resolvedAddress, normalizedSeverity, effectiveDescription, photoUrl]
          )
        : await pool.query(
            `INSERT INTO reports (id, short_code, device_id, latitude, longitude, address, severity, description, photo_url, status, report_count, created_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'menunggu', 1, NOW(), NOW())
             RETURNING *;`,
            [reportId, shortCode, device_id, lat, lon, resolvedAddress, normalizedSeverity, effectiveDescription, photoUrl]
          );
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
        address: newReport.address,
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
        ai_detection: aiDetection,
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
          address: duplicateReport.address,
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
          ai_detection: aiDetection,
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
        address: resolvedAddress,
        severity: normalizedSeverity,
        description: effectiveDescription,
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
        address: newReport.address,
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
        ai_detection: aiDetection,
        data: newReport,
      });
    }
  } catch (error) {
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    if (savedBase64Filename) {
      const base64Path = path.join(UPLOADS_DIR, savedBase64Filename);
      if (fs.existsSync(base64Path)) {
        fs.unlinkSync(base64Path);
      }
    }
    console.error('Error saat memproses laporan:', error);
    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      success: false,
      message: statusCode === 400 ? error.message : 'Terjadi kesalahan pada server saat memproses laporan.',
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
app.patch('/api/reports/:id/status', requireDashboardAuth, async (req, res) => {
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

function findReleaseApkPath() {
  const candidatePaths = [
    path.join(__dirname, 'release/cekjalan-release.apk'),
    path.join(__dirname, '../release/cekjalan-release.apk'),
    '/app/release/cekjalan-release.apk',
  ];
  for (const apkPath of candidatePaths) {
    if (fs.existsSync(apkPath)) {
      return apkPath;
    }
  }
  return null;
}

function buildPublicBaseUrl(req) {
  const configured = process.env.SERVER_BASE_URL;
  if (configured && !configured.includes('localhost') && !configured.includes('127.0.0.1')) {
    return configured.replace(/\/+$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
  const host = req.get('host');
  if (host) {
    return `${proto}://${host}`;
  }
  return SERVER_BASE_URL.replace(/\/+$/, '');
}

/**
 * 6. GET /api/app-update - Endpoint Pemeriksaan Pembaruan Aplikasi Mobile (OTA)
 */
app.get('/api/app-update', (req, res) => {
  const clientVersion = req.query.version || '1.0.0';
  const clientCode = parseInt(req.query.version_code || '1', 10);

  const LATEST_VERSION = '1.0.2';
  const LATEST_VERSION_CODE = 3;
  const hasUpdate = LATEST_VERSION_CODE > clientCode;
  const apkPath = findReleaseApkPath();
  const fileSizeBytes = apkPath ? fs.statSync(apkPath).size : 54597980;
  const publicBase = buildPublicBaseUrl(req);

  return res.json({
    success: true,
    has_update: hasUpdate,
    latest_version: LATEST_VERSION,
    version_code: LATEST_VERSION_CODE,
    current_version: clientVersion,
    is_mandatory: false,
    release_notes: '• Penyesuaian resolusi URL foto & alamat otomatis OSM dari backend\n• Penandaan laporan AI Patroli Pi pada peta & rincian laporan\n• Banner sinkronisasi antrean offline & preset endpoint cepat\n• Perbaikan kode pendek (#RPT-XXXX) & pembaruan peta otomatis',
    download_url: 'https://github.com/idosiregar24/cekJalan/raw/main/release/cekjalan-release.apk',
    direct_apk_url: `${publicBase}/api/app-update/download`,
    file_size_bytes: fileSizeBytes,
    published_at: new Date().toISOString(),
  });
});

/**
 * 7. GET /api/app-update/download - Unduh Berkas APK Rilis Langsung
 */
app.get('/api/app-update/download', (req, res) => {
  const apkPath = findReleaseApkPath();
  if (apkPath) {
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="cekjalan-release.apk"');
    return res.sendFile(apkPath);
  }

  // Fallback: Arahkan langsung ke repositori GitHub raw release
  return res.redirect('https://github.com/idosiregar24/cekJalan/raw/main/release/cekjalan-release.apk');
});

/**
 * 8. Proxy Live Camera Stream & Status dari Raspberry Pi
 */
function resolveCameraTargetUrl(rawUrl, fallbackPath) {
  const candidate = (typeof rawUrl === 'string' && rawUrl.trim()) ? rawUrl.trim() : latestPiStreamUrl;
  const parsed = new URL(candidate);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Protokol URL kamera tidak valid.');
  }
  if (fallbackPath) {
    parsed.pathname = fallbackPath;
    parsed.search = '';
  }
  return parsed;
}

app.get('/api/camera/status', (req, res) => {
  let target;
  try {
    target = resolveCameraTargetUrl(req.query.url, '/health');
  } catch (err) {
    return res.status(400).json({ online: false, error: err.message });
  }

  const client = target.protocol === 'https:' ? https : http;
  const upstream = client.get(target, { timeout: 2500 }, (upRes) => {
    let raw = '';
    upRes.on('data', (chunk) => {
      raw += chunk;
    });
    upRes.on('end', () => {
      try {
        const stats = JSON.parse(raw);
        res.json({ online: upRes.statusCode === 200, streamUrl: latestPiStreamUrl, stats });
      } catch (_e) {
        res.json({ online: false, streamUrl: latestPiStreamUrl, error: 'Respon health kamera bukan JSON' });
      }
    });
  });

  upstream.on('timeout', () => {
    upstream.destroy();
    if (!res.headersSent) {
      res.json({ online: false, streamUrl: latestPiStreamUrl, error: 'Timeout menghubungi kamera Raspberry Pi' });
    }
  });

  upstream.on('error', (err) => {
    if (!res.headersSent) {
      res.json({ online: false, streamUrl: latestPiStreamUrl, error: err.message });
    }
  });
});

app.get('/api/camera/snapshot', (req, res) => {
  let target;
  try {
    target = resolveCameraTargetUrl(req.query.url, '/snapshot.jpg');
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }

  const client = target.protocol === 'https:' ? https : http;
  const upstream = client.get(target, { timeout: 4000 }, (upRes) => {
    if (upRes.statusCode !== 200) {
      upRes.resume();
      return res.status(upRes.statusCode || 502).json({ success: false, message: 'Snapshot kamera belum tersedia' });
    }
    res.setHeader('Content-Type', upRes.headers['content-type'] || 'image/jpeg');
    res.setHeader('Cache-Control', 'no-store');
    upRes.pipe(res);
  });

  upstream.on('timeout', () => {
    upstream.destroy();
    if (!res.headersSent) {
      res.status(504).json({ success: false, message: 'Timeout mengambil snapshot kamera' });
    }
  });

  upstream.on('error', (err) => {
    if (!res.headersSent) {
      res.status(502).json({ success: false, message: `Kamera offline: ${err.message}` });
    }
  });
});

app.get('/api/camera/stream', (req, res) => {
  let target;
  try {
    target = resolveCameraTargetUrl(req.query.url);
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }

  const client = target.protocol === 'https:' ? https : http;
  const upstream = client.get(target, { timeout: 5000 }, (upRes) => {
    if (upRes.statusCode !== 200) {
      upRes.resume();
      return res.status(upRes.statusCode || 502).end();
    }
    res.writeHead(200, {
      'Content-Type': upRes.headers['content-type'] || 'multipart/x-mixed-replace; boundary=frame',
      'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      Connection: 'keep-alive',
    });
    upRes.pipe(res);
  });

  req.on('close', () => {
    upstream.destroy();
  });

  upstream.on('timeout', () => {
    upstream.destroy();
    if (!res.headersSent) {
      res.status(504).end();
    }
  });

  upstream.on('error', () => {
    if (!res.headersSent) {
      res.status(502).end();
    }
  });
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
  console.log(`🔐 Endpoint Auth Login:    POST /api/auth/login (${DASHBOARD_ADMIN_EMAIL})`);
  console.log(`====================================================`);
});
