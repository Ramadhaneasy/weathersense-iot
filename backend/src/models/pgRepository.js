import { normalizeRainLabel } from '../services/analysisService.js';
import { getPool } from '../config/database.js';

function mapUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    fullName: row.full_name,
    username: row.username || row.email?.split('@')[0] || 'admin',
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    avatarUrl: row.avatar_url,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const DEVICE_ONLINE_TIMEOUT_MS = 45_000;

function computeIsConnected(lastSeenAt, isActive) {
  if (!isActive || !lastSeenAt) return false;
  return Date.now() - new Date(lastSeenAt).getTime() <= DEVICE_ONLINE_TIMEOUT_MS;
}

function mapDevice(row) {
  if (!row) return null;
  const isActive = Boolean(row.is_active);
  const isConnected = computeIsConnected(row.last_seen_at, isActive);
  const computedStatus = !isActive
    ? 'inactive'
    : row.status === 'maintenance'
    ? 'maintenance'
    : isConnected
    ? 'online'
    : 'offline';

  return {
    id: row.id,
    deviceCode: row.device_code,
    name: row.name,
    locationId: row.assigned_location_id || null,
    locationName: row.assigned_location_name || row.location_name || '',
    address: row.assigned_location_address || row.address || '',
    latitude:
      row.assigned_location_lat !== null && row.assigned_location_lat !== undefined
        ? Number(row.assigned_location_lat)
        : row.latitude !== null && row.latitude !== undefined
        ? Number(row.latitude)
        : null,
    longitude:
      row.assigned_location_lng !== null && row.assigned_location_lng !== undefined
        ? Number(row.assigned_location_lng)
        : row.longitude !== null && row.longitude !== undefined
        ? Number(row.longitude)
        : null,
    description: row.description || '',
    sensors: Array.isArray(row.sensors) ? row.sensors : [],
    status: computedStatus,
    isConnected,
    isActive,
    lastSeenAt: row.last_seen_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    readingCount: row.reading_count !== undefined ? Number(row.reading_count) : undefined,
  };
}

function mapLocation(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    address: row.address,
    latitude: row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : null,
    longitude: row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : null,
    description: row.description || '',
    deviceId: row.device_id || null,
    deviceCode: row.device_code || null,
    deviceName: row.device_name || null,
    deviceStatus: row.device_status || null,
    deviceSensors: Array.isArray(row.device_sensors) ? row.device_sensors : [],
    deviceLastSeenAt: row.device_last_seen_at || null,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapReading(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    deviceId: row.device_id,
    deviceCode: row.device_code,
    deviceName: row.device_name,
    locationName: row.location_name || '',
    temperature: Number(row.temperature),
    humidity: Number(row.humidity),
    lightMode: row.light_mode || 'legacy',
    lightRaw: Number(row.light_raw),
    lightPercent: Number(row.light_percent),
    lightCategory: row.light_category,
    rainRaw: Number(row.rain_raw ?? 0),
    rainPercent: Number(row.rain_percent ?? 0),
    rainStatus: normalizeRainLabel(row.rain_status),
    environmentCondition: row.environment_condition,
    isSimulated: Boolean(row.is_simulated),
    recordedAt: row.recorded_at,
  };
}

function mapEvent(row) {
  return {
    id: Number(row.id),
    deviceId: row.device_id,
    eventType: row.event_type,
    message: row.message,
    metadata: row.metadata || {},
    createdBy: row.created_by || null,
    createdByName: row.created_by_name || null,
    createdAt: row.created_at,
  };
}

function mapSettings(row) {
  return {
    sendIntervalSeconds: Number(row.send_interval_seconds),
    tempMinThreshold: Number(row.temp_min_threshold),
    tempMaxThreshold: Number(row.temp_max_threshold),
    humidityMinThreshold: Number(row.humidity_min_threshold),
    humidityMaxThreshold: Number(row.humidity_max_threshold),
    lightDarkThreshold: Number(row.light_dark_threshold),
    lightBrightThreshold: Number(row.light_bright_threshold),
    rainDrizzleThreshold: Number(row.rain_drizzle_threshold ?? 900),
    rainHeavyThreshold: Number(row.rain_heavy_threshold ?? 2600),
    rainAlertEnabled: row.rain_alert_enabled !== undefined ? Boolean(row.rain_alert_enabled) : true,
    notificationsEnabled: Boolean(row.notifications_enabled),
    emailAlertsEnabled: Boolean(row.email_alerts_enabled),
    alertEmail: row.alert_email || '',
    simulationEnabled: Boolean(row.simulation_enabled),
    defaultTheme: row.default_theme === 'dark' ? 'dark' : 'light',
    updatedAt: row.updated_at,
  };
}

const DEVICE_SELECT = `
  SELECT d.*,
         l.id AS assigned_location_id,
         l.name AS assigned_location_name,
         l.address AS assigned_location_address,
         l.latitude AS assigned_location_lat,
         l.longitude AS assigned_location_lng,
         (SELECT COUNT(*)::int FROM sensor_readings sr WHERE sr.device_id = d.id) AS reading_count
  FROM devices d
  LEFT JOIN locations l ON l.device_id = d.id
`;

const LOCATION_SELECT = `
  SELECT l.*,
         d.device_code,
         d.name AS device_name,
         d.status AS device_status,
         d.sensors AS device_sensors,
         d.last_seen_at AS device_last_seen_at
  FROM locations l
  LEFT JOIN devices d ON d.id = l.device_id
`;

export const pgRepository = {
  driver: 'postgresql',

  async findUserByEmail(email) {
    const { rows } = await getPool().query('SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1', [email]);
    return mapUser(rows[0]);
  },

  async findUserByUsernameOrEmail(identifier) {
    const { rows } = await getPool().query(
      'SELECT * FROM users WHERE LOWER(username) = LOWER($1) OR LOWER(email) = LOWER($1) LIMIT 1',
      [identifier]
    );
    return mapUser(rows[0]);
  },

  async findUserById(id) {
    const { rows } = await getPool().query('SELECT * FROM users WHERE id = $1 LIMIT 1', [id]);
    return mapUser(rows[0]);
  },

  async updateUserLastLogin(id) {
    await getPool().query('UPDATE users SET last_login_at = NOW(), updated_at = NOW() WHERE id = $1', [id]);
  },

  async updateUserProfile(id, { fullName, email }) {
    const { rows } = await getPool().query(
      `UPDATE users SET full_name = $2, email = LOWER($3), updated_at = NOW() WHERE id = $1 RETURNING *`,
      [id, fullName, email]
    );
    return mapUser(rows[0]);
  },

  async updateUserPassword(id, passwordHash) {
    await getPool().query('UPDATE users SET password_hash = $2, updated_at = NOW() WHERE id = $1', [id, passwordHash]);
  },

  // ===================== LOCATIONS =====================
  async listLocations({ includeInactive = true, onlyWithDevice = false } = {}) {
    const conds = [];
    if (!includeInactive) conds.push('l.is_active = TRUE');
    if (onlyWithDevice) conds.push('l.device_id IS NOT NULL AND d.is_active = TRUE');
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const { rows } = await getPool().query(
      `${LOCATION_SELECT} ${where} ORDER BY l.is_active DESC, l.created_at DESC`
    );
    return rows.map(mapLocation);
  },

  async getLocationById(id) {
    const { rows } = await getPool().query(`${LOCATION_SELECT} WHERE l.id = $1 LIMIT 1`, [id]);
    return mapLocation(rows[0]);
  },

  async createLocation(data, adminUserId) {
    const pool = getPool();
    const deviceId = data.deviceId || null;

    if (deviceId) {
      const dev = await this.getDeviceById(deviceId);
      if (!dev) {
        const err = new Error('Perangkat ESP32 yang dipilih tidak ditemukan.');
        err.status = 404;
        throw err;
      }
      if (dev.locationId) {
        const err = new Error(
          `Perangkat ${dev.deviceCode} sudah terpasang di lokasi "${dev.locationName}". Pilih ESP32 lain atau lepas terlebih dahulu.`
        );
        err.status = 409;
        throw err;
      }
    }

    const { rows } = await pool.query(
      `INSERT INTO locations (name, address, latitude, longitude, description, device_id, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [
        data.name,
        data.address,
        data.latitude ?? null,
        data.longitude ?? null,
        data.description || '',
        deviceId,
        data.isActive ?? true,
      ]
    );

    if (deviceId) {
      await pool.query(
        `UPDATE devices
         SET location_name = $2, address = $3, latitude = $4, longitude = $5,
             status = CASE WHEN is_active THEN 'online' ELSE status END, updated_at = NOW()
         WHERE id = $1`,
        [deviceId, data.name, data.address, data.latitude ?? null, data.longitude ?? null]
      );
      await this.insertEvent(
        deviceId,
        'LOCATION_ASSIGNED',
        `Perangkat dipasang ke lokasi baru "${data.name}".`,
        { locationName: data.name, address: data.address },
        adminUserId
      );
    }

    return this.getLocationById(rows[0].id);
  },

  async updateLocation(id, data, adminUserId) {
    const pool = getPool();
    const existing = await this.getLocationById(id);
    if (!existing) return null;

    const nextDeviceId = data.deviceId || null;
    if (nextDeviceId && nextDeviceId !== existing.deviceId) {
      const dev = await this.getDeviceById(nextDeviceId);
      if (!dev) {
        const err = new Error('Perangkat ESP32 yang dipilih tidak ditemukan.');
        err.status = 404;
        throw err;
      }
      if (dev.locationId && dev.locationId !== id) {
        const err = new Error(
          `Perangkat ${dev.deviceCode} sedang digunakan pada lokasi "${dev.locationName}".`
        );
        err.status = 409;
        throw err;
      }
    }

    await pool.query(
      `UPDATE locations
       SET name = $2, address = $3, latitude = $4, longitude = $5,
           description = $6, device_id = $7, is_active = $8, updated_at = NOW()
       WHERE id = $1`,
      [
        id,
        data.name,
        data.address,
        data.latitude ?? null,
        data.longitude ?? null,
        data.description ?? '',
        nextDeviceId,
        data.isActive ?? existing.isActive,
      ]
    );

    // Jika ESP32 lama dilepas dari lokasi ini, bersihkan label lokasi di devices tanpa menghapus sensor_readings
    if (existing.deviceId && existing.deviceId !== nextDeviceId) {
      await pool.query(
        `UPDATE devices SET location_name = '', address = '', updated_at = NOW() WHERE id = $1`,
        [existing.deviceId]
      );
      await this.insertEvent(
        existing.deviceId,
        'LOCATION_UNASSIGNED',
        `Perangkat dilepas dari lokasi "${existing.name}". Riwayat pengukuran tetap aman.`,
        { previousLocation: existing.name },
        adminUserId
      );
    }

    if (nextDeviceId) {
      await pool.query(
        `UPDATE devices
         SET location_name = $2, address = $3, latitude = $4, longitude = $5, updated_at = NOW()
         WHERE id = $1`,
        [nextDeviceId, data.name, data.address, data.latitude ?? null, data.longitude ?? null]
      );
      await this.insertEvent(
        nextDeviceId,
        'LOCATION_UPDATED',
        `Lokasi pemasangan diperbarui menjadi "${data.name}". Riwayat data sensor tetap dipertahankan.`,
        { locationName: data.name, address: data.address },
        adminUserId
      );
    }

    return this.getLocationById(id);
  },

  async deleteLocation(id, adminUserId) {
    const pool = getPool();
    const existing = await this.getLocationById(id);
    if (!existing) return { deleted: false };

    if (existing.deviceId) {
      await pool.query(
        `UPDATE devices SET location_name = '', address = '', updated_at = NOW() WHERE id = $1`,
        [existing.deviceId]
      );
      await this.insertEvent(
        existing.deviceId,
        'LOCATION_REMOVED',
        `Lokasi "${existing.name}" dihapus oleh Admin. Perangkat kembali tersedia dan riwayat pengukuran tetap tersimpan.`,
        { previousLocation: existing.name },
        adminUserId
      );
    }

    await pool.query('DELETE FROM locations WHERE id = $1', [id]);
    return { deleted: true };
  },

  // ===================== DEVICES =====================
  async listDevices({ includeInactive = true, onlyAssignedActive = false } = {}) {
    const conds = [];
    if (!includeInactive) conds.push('d.is_active = TRUE');
    if (onlyAssignedActive) conds.push('l.id IS NOT NULL AND l.is_active = TRUE AND d.is_active = TRUE');
    const whereClause = conds.length ? `WHERE ${conds.join(' AND ')}` : '';

    const { rows } = await getPool().query(
      `${DEVICE_SELECT} ${whereClause} ORDER BY d.is_active DESC, d.created_at ASC`
    );
    return rows.map(mapDevice);
  },

  async getDeviceById(id, includeCount = true) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id))) return null;
    const { rows } = await getPool().query(`${includeCount ? DEVICE_SELECT : DEVICE_SELECT.replace(",\n         (SELECT COUNT(*)::int FROM sensor_readings sr WHERE sr.device_id = d.id) AS reading_count", "")} WHERE d.id = $1 LIMIT 1`, [id]);
    return mapDevice(rows[0]);
  },

  async getDeviceByCode(deviceCode, includeCount = true) {
    const { rows } = await getPool().query(
      `${includeCount ? DEVICE_SELECT : DEVICE_SELECT.replace(",\n         (SELECT COUNT(*)::int FROM sensor_readings sr WHERE sr.device_id = d.id) AS reading_count", "")} WHERE UPPER(d.device_code) = UPPER($1) LIMIT 1`,
      [deviceCode]
    );
    return mapDevice(rows[0]);
  },

  async createDevice(data, adminUserId) {
    const { rows } = await getPool().query(
      `INSERT INTO devices (
        device_code, name, location_name, address, latitude, longitude,
        description, sensors, status, is_active
      )
      VALUES (UPPER($1), $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10)
      RETURNING id`,
      [
        data.deviceCode,
        data.name,
        data.locationName || '',
        data.address || '',
        data.latitude ?? null,
        data.longitude ?? null,
        data.description || '',
        JSON.stringify(data.sensors),
        data.status || 'offline',
        data.status !== 'inactive',
      ]
    );
    const created = await this.getDeviceById(rows[0].id);
    await this.insertEvent(
      created.id,
      'CREATED',
      `Perangkat ESP32 ${created.deviceCode} (${created.name}) ditambahkan ke inventaris.`,
      {},
      adminUserId
    );
    return created;
  },

  async updateDevice(id, data, adminUserId) {
    const existing = await this.getDeviceById(id);
    if (!existing) return null;

    const isActive = data.status === 'inactive' ? false : data.isActive ?? existing.isActive;
    const nextStatus = isActive === false ? 'inactive' : data.status || existing.status;

    await getPool().query(
      `UPDATE devices
       SET name = $2,
           location_name = $3,
           address = $4,
           latitude = $5,
           longitude = $6,
           description = $7,
           sensors = $8::jsonb,
           status = $9,
           is_active = $10,
           updated_at = NOW()
       WHERE id = $1`,
      [
        id,
        data.name,
        data.locationName ?? existing.locationName,
        data.address ?? existing.address,
        data.latitude ?? existing.latitude,
        data.longitude ?? existing.longitude,
        data.description ?? '',
        JSON.stringify(data.sensors),
        nextStatus,
        isActive,
      ]
    );

    if (existing.locationId && data.locationName) {
      await getPool().query(
        `UPDATE locations SET name = $2, address = $3, latitude = $4, longitude = $5, updated_at = NOW() WHERE id = $1`,
        [
          existing.locationId,
          data.locationName,
          data.address ?? existing.address,
          data.latitude ?? existing.latitude,
          data.longitude ?? existing.longitude,
        ]
      );
    }

    const updated = await this.getDeviceById(id);
    await this.insertEvent(
      id,
      'CONFIG_UPDATED',
      `Konfigurasi perangkat ${updated.deviceCode} diperbarui.`,
      { status: updated.status },
      adminUserId
    );
    return updated;
  },

  async setDeviceActiveStatus(id, isActive, adminUserId) {
    const existing = await this.getDeviceById(id);
    if (!existing) return null;

    const nextStatus = isActive ? 'online' : 'inactive';
    await getPool().query(
      `UPDATE devices SET is_active = $2, status = $3, updated_at = NOW() WHERE id = $1`,
      [id, isActive, nextStatus]
    );

    await this.insertEvent(
      id,
      isActive ? 'REACTIVATED' : 'DEACTIVATED',
      isActive
        ? `Perangkat ${existing.deviceCode} diaktifkan kembali.`
        : `Perangkat ${existing.deviceCode} dinonaktifkan. Seluruh riwayat pengukuran tetap tersimpan di database.`,
      { preservedReadings: existing.readingCount || 0 },
      adminUserId
    );

    return this.getDeviceById(id);
  },

  async deleteDevice(id) {
    const existing = await this.getDeviceById(id);
    if (!existing) return { deleted: false, reason: 'NOT_FOUND' };
    if ((existing.readingCount || 0) > 0) {
      return { deleted: false, reason: 'HAS_HISTORY', readingCount: existing.readingCount };
    }
    await getPool().query('DELETE FROM devices WHERE id = $1', [id]);
    return { deleted: true };
  },

  async touchDeviceSeen(deviceId, status = 'online') {
    await getPool().query(
      `UPDATE devices
       SET last_seen_at = NOW(),
           status = CASE WHEN is_active AND status <> 'maintenance' THEN $2 ELSE status END,
           updated_at = NOW()
       WHERE id = $1`,
      [deviceId, status]
    );
  },

  async upsertDiscoveredDevice({ deviceCode, name = null, sensors = null }) {
    const existing = await this.getDeviceByCode(deviceCode, false);
    if (existing) {
      const wasConnected = existing.isConnected;
      await this.touchDeviceSeen(existing.id, 'online');
      if (Array.isArray(sensors) && sensors.length) await getPool().query('UPDATE devices SET sensors = $2::jsonb WHERE id = $1', [existing.id, JSON.stringify(sensors)]);
      return { device: await this.getDeviceById(existing.id, false), isNew: false, reconnected: !wasConnected };
    }

    const codeUpper = String(deviceCode).trim().toUpperCase();
    const defaultSensors =
      Array.isArray(sensors) && sensors.length > 0
        ? sensors
        : [
            'DHT11 (Suhu & Kelembapan Udara)',
            'LDR (Intensitas Cahaya ADC)',
            'Raindrop MH-RD (Deteksi Hujan ADC)',
          ];

    const { rows } = await getPool().query(
      `INSERT INTO devices (
        device_code, name, location_name, address, description, sensors, status, is_active, last_seen_at
      )
      VALUES ($1, $2, '', '', 'Terdeteksi otomatis dari koneksi ESP32', $3::jsonb, 'online', TRUE, NOW())
      RETURNING id`,
      [codeUpper, name || `ESP32 (${codeUpper})`, JSON.stringify(defaultSensors)]
    );

    const created = await this.getDeviceById(rows[0].id);
    await this.insertEvent(
      created.id,
      'CONNECTED',
      `Perangkat ${created.deviceCode} terhubung otomatis dan siap dipilih untuk lokasi pemantauan.`
    );
    return { device: created, isNew: true };
  },

  async insertReading(reading) {
    const { rows } = await getPool().query(
      `INSERT INTO sensor_readings (
        device_id, temperature, humidity, light_raw, light_percent,
        light_category, rain_raw, rain_percent, rain_status,
        environment_condition, is_simulated, recorded_at, light_mode
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, COALESCE($12, NOW()), $13)
      RETURNING *`,
      [
        reading.deviceId,
        reading.temperature,
        reading.humidity,
        reading.lightRaw,
        reading.lightPercent,
        reading.lightCategory,
        Math.round(Number(reading.rainRaw ?? 0)),
        Number(reading.rainPercent ?? 0),
        reading.rainStatus || 'Kering',
        reading.environmentCondition,
        Boolean(reading.isSimulated),
        reading.recordedAt || null,
        reading.lightMode || 'legacy',
      ]
    );

    const device = await this.getDeviceById(reading.deviceId, false);
    return mapReading({
      ...rows[0],
      device_code: device?.deviceCode,
      device_name: device?.name,
      location_name: device?.locationName,
    });
  },

  async getLatestReading(deviceId = null) {
    const params = [];
    let where = '';
    if (deviceId) {
      params.push(deviceId);
      where = 'WHERE sr.device_id = $1';
    }
    const { rows } = await getPool().query(
      `SELECT sr.*, d.device_code, d.name AS device_name, COALESCE(l.name, d.location_name) AS location_name
       FROM sensor_readings sr
       JOIN devices d ON d.id = sr.device_id
       LEFT JOIN locations l ON l.device_id = d.id
       ${where}
       ORDER BY sr.is_simulated ASC, sr.recorded_at DESC, sr.id DESC
       LIMIT 1`,
      params
    );
    return mapReading(rows[0]);
  },

  async getReadings({
    deviceId = null,
    startDate = null,
    endDate = null,
    rangeHours = null,
    limit = 200,
    order = 'DESC',
    skipStats = false,
    isSimulated = null,
  } = {}) {
    const conditions = [];
    const params = [];

    if (deviceId) {
      params.push(deviceId);
      conditions.push(`sr.device_id = $${params.length}`);
    }
    if (typeof isSimulated === 'boolean') { params.push(isSimulated); conditions.push(`sr.is_simulated = $${params.length}`); }
    if (rangeHours) {
      params.push(Number(rangeHours));
      conditions.push(`sr.recorded_at >= NOW() - ($${params.length} || ' hours')::INTERVAL`);
    }
    if (startDate) {
      params.push(new Date(startDate));
      conditions.push(`sr.recorded_at >= $${params.length}`);
    }
    if (endDate) {
      params.push(new Date(endDate));
      conditions.push(`sr.recorded_at <= $${params.length}`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const safeOrder = order === 'ASC' ? 'ASC' : 'DESC';

    const limitParams = [...params, Number(limit)];
    const readingsQuery = getPool().query(
      `SELECT sr.*, d.device_code, d.name AS device_name, COALESCE(l.name, d.location_name) AS location_name
       FROM sensor_readings sr
       JOIN devices d ON d.id = sr.device_id
       LEFT JOIN locations l ON l.device_id = d.id
       ${where}
       ORDER BY sr.recorded_at DESC, sr.id DESC
       LIMIT $${limitParams.length}`,
      limitParams
    );

    if (skipStats) {
      const { rows } = await readingsQuery;
      return {
        readings: (safeOrder === 'ASC' ? [...rows].reverse() : rows).map(mapReading),
        totalAvailable: rows.length,
        stats: null,
      };
    }

    const [countQuery, statsQuery, { rows }] = await Promise.all([
      getPool().query(`SELECT COUNT(*)::int AS total FROM sensor_readings sr ${where}`, params),
      getPool().query(
        `SELECT
          COUNT(*)::int AS count,
          COALESCE(AVG(temperature), 0) AS temp_avg,
          COALESCE(MIN(temperature), 0) AS temp_min,
          COALESCE(MAX(temperature), 0) AS temp_max,
          COALESCE(AVG(humidity), 0) AS hum_avg,
          COALESCE(MIN(humidity), 0) AS hum_min,
          COALESCE(MAX(humidity), 0) AS hum_max,
          COALESCE(AVG(light_raw), 0) AS light_avg,
          COALESCE(MIN(light_raw), 0) AS light_min,
          COALESCE(MAX(light_raw), 0) AS light_max,
          COALESCE(AVG(rain_raw), 0) AS rain_avg,
          COALESCE(MIN(rain_raw), 0) AS rain_min,
          COALESCE(MAX(rain_raw), 0) AS rain_max
         FROM sensor_readings sr ${where}`,
        params
      ),
      readingsQuery,
    ]);

    const st = statsQuery.rows[0];
    return {
      readings: (safeOrder === 'ASC' ? [...rows].reverse() : rows).map(mapReading),
      totalAvailable: countQuery.rows[0].total,
      stats: {
        count: Number(st.count),
        temperature: {
          avg: Number(Number(st.temp_avg).toFixed(2)),
          min: Number(Number(st.temp_min).toFixed(2)),
          max: Number(Number(st.temp_max).toFixed(2)),
        },
        humidity: {
          avg: Number(Number(st.hum_avg).toFixed(2)),
          min: Number(Number(st.hum_min).toFixed(2)),
          max: Number(Number(st.hum_max).toFixed(2)),
        },
        lightRaw: {
          avg: Math.round(Number(st.light_avg)),
          min: Math.round(Number(st.light_min)),
          max: Math.round(Number(st.light_max)),
        },
        rainRaw: {
          avg: Math.round(Number(st.rain_avg)),
          min: Math.round(Number(st.rain_min)),
          max: Math.round(Number(st.rain_max)),
        },
      },
    };
  },

  async insertEvent(deviceId, eventType, message, metadata = {}, createdBy = null) {
    const { rows } = await getPool().query(
      `INSERT INTO device_events (device_id, event_type, message, metadata, created_by)
       VALUES ($1, $2, $3, $4::jsonb, $5)
       RETURNING *`,
      [deviceId, eventType, message, JSON.stringify(metadata), createdBy]
    );
    return mapEvent(rows[0]);
  },

  async getEventsByDevice(deviceId, limit = 30) {
    const { rows } = await getPool().query(
      `SELECT de.*, u.full_name AS created_by_name
       FROM device_events de
       LEFT JOIN users u ON u.id = de.created_by
       WHERE de.device_id = $1
       ORDER BY de.created_at DESC
       LIMIT $2`,
      [deviceId, limit]
    );
    return rows.map(mapEvent);
  },

  async getSettings() {
    const { rows } = await getPool().query('SELECT * FROM system_settings WHERE id = 1 LIMIT 1');
    if (!rows[0]) {
      await getPool().query('INSERT INTO system_settings (id) VALUES (1) ON CONFLICT DO NOTHING');
      const retry = await getPool().query('SELECT * FROM system_settings WHERE id = 1 LIMIT 1');
      return mapSettings(retry.rows[0]);
    }
    return mapSettings(rows[0]);
  },

  async updateSettings(payload) {
    const { rows } = await getPool().query(
      `UPDATE system_settings
       SET send_interval_seconds = $1,
           temp_min_threshold = $2,
           temp_max_threshold = $3,
           humidity_min_threshold = $4,
           humidity_max_threshold = $5,
           light_dark_threshold = $6,
           light_bright_threshold = $7,
           rain_drizzle_threshold = $8,
           rain_heavy_threshold = $9,
           rain_alert_enabled = $10,
           notifications_enabled = $11,
           email_alerts_enabled = $12,
           alert_email = $13,
           simulation_enabled = $14,
           default_theme = $15,
           updated_at = NOW()
       WHERE id = 1
       RETURNING *`,
      [
        payload.sendIntervalSeconds,
        payload.tempMinThreshold,
        payload.tempMaxThreshold,
        payload.humidityMinThreshold,
        payload.humidityMaxThreshold,
        payload.lightDarkThreshold,
        payload.lightBrightThreshold,
        payload.rainDrizzleThreshold ?? 900,
        payload.rainHeavyThreshold ?? 2600,
        payload.rainAlertEnabled ?? true,
        payload.notificationsEnabled,
        payload.emailAlertsEnabled,
        payload.alertEmail || '',
        payload.simulationEnabled,
        payload.defaultTheme,
      ]
    );
    return mapSettings(rows[0]);
  },

  async getSystemMetrics() {
    const [devRes, locRes, readRes] = await Promise.all([
      getPool().query('SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE is_active)::int AS active FROM devices'),
      getPool().query('SELECT COUNT(*)::int AS total FROM locations WHERE is_active = TRUE'),
      getPool().query('SELECT COUNT(*)::int AS total FROM sensor_readings'),
    ]);
    return {
      totalDevices: devRes.rows[0].total,
      activeDevices: devRes.rows[0].active,
      activeLocations: locRes.rows[0].total,
      totalReadings: readRes.rows[0].total,
    };
  },
};
