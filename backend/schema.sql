-- ====================================================================
-- CEKJALAN DATABASE SCHEMA (PostgreSQL + PostGIS)
-- Sistem Pelaporan Jalan Rusak Publik Real-time
-- ====================================================================

-- 1. Pastikan Ekstensi Spasial PostGIS dan UUID aktif
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "postgis";

-- 2. Tipe Enum untuk Tingkat Kerusakan dan Status Laporan
DO $$ BEGIN
    CREATE TYPE road_severity_type AS ENUM ('ringan', 'sedang', 'berat');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE report_status_type AS ENUM ('menunggu', 'diproses', 'selesai');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 3. Tabel Utama: reports (Laporan Jalan Rusak)
CREATE TABLE IF NOT EXISTS reports (
    id VARCHAR(64) PRIMARY KEY,                         -- Format UUIDv7 (di-generate di client/server)
    short_code VARCHAR(16) NOT NULL UNIQUE,             -- Format #RPT-XXXX untuk identifikasi publik yang ramah
    device_id VARCHAR(64) NOT NULL,                     -- UUID Anonim Perangkat Pelapor
    latitude DOUBLE PRECISION NOT NULL,                 -- Koordinat Lintang WGS84
    longitude DOUBLE PRECISION NOT NULL,                -- Koordinat Bujur WGS84
    geom geometry(Point, 4326) NOT NULL,                -- Point Geometri Spasial EPSG:4326
    address TEXT,                                       -- Nama jalan / kelurahan / kecamatan (Reverse Geocoding)
    severity VARCHAR(20) NOT NULL DEFAULT 'sedang',     -- 'ringan', 'sedang', 'berat'
    description TEXT,                                   -- Catatan keterangan kondisi jalan
    photo_url TEXT,                                     -- URL file foto jalan rusak
    status VARCHAR(20) NOT NULL DEFAULT 'menunggu',     -- 'menunggu', 'diproses', 'selesai'
    report_count INTEGER NOT NULL DEFAULT 1,            -- Jumlah warga yang melaporkan titik ini (Deduplikasi)
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),      -- Waktu awal laporan dibuat
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()       -- Waktu terakhir diperbarui / ada pelapor baru
);

-- 4. Indeks Spasial & Kinerja Tinggi
-- Indeks GIST untuk pencarian radius spasial super cepat (< 10 meter)
CREATE INDEX IF NOT EXISTS idx_reports_geom ON reports USING GIST (geom);

-- Indeks B-Tree untuk query pencarian umum
CREATE INDEX IF NOT EXISTS idx_reports_device_id ON reports(device_id);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);
CREATE INDEX IF NOT EXISTS idx_reports_short_code ON reports(short_code);
CREATE INDEX IF NOT EXISTS idx_reports_created_at ON reports(created_at DESC);

-- 5. Tabel Audit & Rate Limiting: report_logs
-- Mencatat setiap transaksi laporan untuk audit trail dan mencegah spamming
CREATE TABLE IF NOT EXISTS report_logs (
    id BIGSERIAL PRIMARY KEY,
    report_id VARCHAR(64) NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    device_id VARCHAR(64) NOT NULL,
    action VARCHAR(32) NOT NULL,                        -- 'create', 'upvote_duplicate', 'status_change'
    ip_address VARCHAR(45),
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_report_logs_device_time ON report_logs(device_id, created_at DESC);

-- 6. Tabel Akun Operator / Admin Dashboard Web: dashboard_users
CREATE TABLE IF NOT EXISTS dashboard_users (
    id VARCHAR(64) PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    name VARCHAR(120) NOT NULL DEFAULT 'Admin CekJalan',
    role VARCHAR(32) NOT NULL DEFAULT 'admin',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dashboard_users_email ON dashboard_users(LOWER(email));

-- ====================================================================
-- FUNGSI & TRIGGER OTOMATIS
-- ====================================================================

-- Trigger Otomatis: Sinkronisasi kolom 'geom' dari nilai latitude & longitude
CREATE OR REPLACE FUNCTION fn_sync_report_geometry()
RETURNS TRIGGER AS $$
BEGIN
    NEW.geom := ST_SetSRID(ST_MakePoint(NEW.longitude, NEW.latitude), 4326);
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_report_geometry ON reports;
CREATE TRIGGER trg_sync_report_geometry
BEFORE INSERT OR UPDATE OF latitude, longitude ON reports
FOR EACH ROW
EXECUTE FUNCTION fn_sync_report_geometry();

-- ====================================================================
-- QUERY CONTOH DETEKSI DUPLIKASI SPASIAL DALAM RADIUS 10 METER
-- ====================================================================
-- Digunakan di API POST /api/reports:
-- Jika titik yang dilaporkan berada dalam radius 10 meter dari laporan yang masih 'menunggu' atau 'diproses',
-- sistem akan menggabungkannya ke laporan yang ada dan menaikkan report_count (+1).
--
-- Parameter: :target_lon, :target_lat
-- SELECT id, short_code, report_count, status,
--        ST_Distance(geom::geography, ST_SetSRID(ST_MakePoint(:target_lon, :target_lat), 4326)::geography) AS distance_meters
-- FROM reports
-- WHERE status != 'selesai'
--   AND ST_DWithin(geom::geography, ST_SetSRID(ST_MakePoint(:target_lon, :target_lat), 4326)::geography, 10.0)
-- ORDER BY distance_meters ASC
-- LIMIT 1;
