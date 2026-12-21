-- WeatherSense IoT Mini Weather Station - Skema Database PostgreSQL
-- Mendukung PostgreSQL 14+ (UUID bawaan gen_random_uuid)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Tabel users: Menyimpan akun Admin dan hak akses
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(120) NOT NULL,
  username VARCHAR(80) NOT NULL UNIQUE,
  email VARCHAR(180) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'admin' CHECK (role IN ('admin')),
  avatar_url TEXT,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS username VARCHAR(80) UNIQUE;

-- 2. Tabel devices: Inventaris perangkat ESP32 & sensor fisiknya
CREATE TABLE IF NOT EXISTS devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_code VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(140) NOT NULL,
  location_name VARCHAR(180) NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  latitude DOUBLE PRECISION CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
  longitude DOUBLE PRECISION CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),
  description TEXT DEFAULT '',
  sensors JSONB NOT NULL DEFAULT '["DHT11 (Suhu & Kelembapan Udara)", "LDR (Intensitas Cahaya ADC)", "Raindrop MH-RD (Deteksi Hujan ADC)"]'::jsonb,
  status VARCHAR(24) NOT NULL DEFAULT 'offline' CHECK (status IN ('online', 'offline', 'maintenance', 'inactive')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_seen_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Tabel locations: Lokasi pemantauan yang dibuat Admin dan dipasangkan ke 1 perangkat ESP32
CREATE TABLE IF NOT EXISTS locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(180) NOT NULL,
  address TEXT NOT NULL,
  latitude DOUBLE PRECISION CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
  longitude DOUBLE PRECISION CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),
  description TEXT DEFAULT '',
  device_id UUID UNIQUE REFERENCES devices(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Tabel sensor_readings: Menyimpan riwayat pengukuran sensor
-- ON DELETE RESTRICT memastikan riwayat sensor tidak hilang saat lokasi diubah atau perangkat dinonaktifkan
CREATE TABLE IF NOT EXISTS sensor_readings (
  id BIGSERIAL PRIMARY KEY,
  device_id UUID NOT NULL REFERENCES devices(id) ON DELETE RESTRICT,
  temperature NUMERIC(5, 2) NOT NULL CHECK (temperature >= -40 AND temperature <= 100),
  humidity NUMERIC(5, 2) NOT NULL CHECK (humidity >= 0 AND humidity <= 100),
  light_mode VARCHAR(10) NOT NULL DEFAULT 'legacy' CHECK (light_mode IN ('legacy','digital','analog')),
  light_raw INTEGER NOT NULL CHECK (light_raw >= 0 AND light_raw <= 4095),
  light_percent NUMERIC(5, 2) NOT NULL CHECK (light_percent >= 0 AND light_percent <= 100),
  light_category VARCHAR(60) NOT NULL,
  rain_raw INTEGER NOT NULL DEFAULT 0 CHECK (rain_raw >= 0 AND rain_raw <= 4095),
  rain_percent NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (rain_percent >= 0 AND rain_percent <= 100),
  rain_status VARCHAR(60) NOT NULL DEFAULT 'Kering',
  environment_condition VARCHAR(120) NOT NULL,
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE sensor_readings ADD COLUMN IF NOT EXISTS light_mode VARCHAR(10) NOT NULL DEFAULT 'legacy';

-- Migrasi aman untuk database lama agar kolom sensor hujan otomatis ditambahkan
ALTER TABLE sensor_readings ADD COLUMN IF NOT EXISTS rain_raw INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sensor_readings ADD COLUMN IF NOT EXISTS rain_percent NUMERIC(5, 2) NOT NULL DEFAULT 0;
ALTER TABLE sensor_readings ADD COLUMN IF NOT EXISTS rain_status VARCHAR(60) NOT NULL DEFAULT 'Kering';

CREATE INDEX IF NOT EXISTS idx_sensor_readings_device_time
  ON sensor_readings (device_id, recorded_at DESC);

CREATE INDEX IF NOT EXISTS idx_sensor_readings_device_source_time
  ON sensor_readings (device_id, is_simulated, recorded_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_sensor_readings_time
  ON sensor_readings (recorded_at DESC);

-- 5. Tabel device_events: Menyimpan log status perangkat, pemasangan lokasi, dan kejadian koneksi
CREATE TABLE IF NOT EXISTS device_events (
  id BIGSERIAL PRIMARY KEY,
  device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  event_type VARCHAR(50) NOT NULL,
  message TEXT NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_device_events_device_time
  ON device_events (device_id, created_at DESC);

-- 6. Tabel system_settings: Menyimpan konfigurasi sistem global (singleton row)
CREATE TABLE IF NOT EXISTS system_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  send_interval_seconds INTEGER NOT NULL DEFAULT 2 CHECK (send_interval_seconds >= 1 AND send_interval_seconds <= 3600),
  temp_min_threshold NUMERIC(5, 2) NOT NULL DEFAULT 18.00,
  temp_max_threshold NUMERIC(5, 2) NOT NULL DEFAULT 34.00,
  humidity_min_threshold NUMERIC(5, 2) NOT NULL DEFAULT 40.00,
  humidity_max_threshold NUMERIC(5, 2) NOT NULL DEFAULT 85.00,
  light_dark_threshold INTEGER NOT NULL DEFAULT 900 CHECK (light_dark_threshold >= 0 AND light_dark_threshold <= 4095),
  light_bright_threshold INTEGER NOT NULL DEFAULT 2800 CHECK (light_bright_threshold >= 0 AND light_bright_threshold <= 4095),
  rain_drizzle_threshold INTEGER NOT NULL DEFAULT 900 CHECK (rain_drizzle_threshold >= 0 AND rain_drizzle_threshold <= 4095),
  rain_heavy_threshold INTEGER NOT NULL DEFAULT 2600 CHECK (rain_heavy_threshold >= 0 AND rain_heavy_threshold <= 4095),
  rain_alert_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  email_alerts_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  alert_email VARCHAR(180) DEFAULT '',
  simulation_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  default_theme VARCHAR(16) NOT NULL DEFAULT 'light' CHECK (default_theme IN ('light', 'dark')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS rain_drizzle_threshold INTEGER NOT NULL DEFAULT 900;
ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS rain_heavy_threshold INTEGER NOT NULL DEFAULT 2600;
ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS rain_alert_enabled BOOLEAN NOT NULL DEFAULT TRUE;

INSERT INTO system_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
