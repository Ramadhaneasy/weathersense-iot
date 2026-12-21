import { getRepository } from '../models/repository.js';
import {
  classifyLight,
  classifyRain,
  classifyEnvironmentPoint,
  analyzeEnvironment,
} from '../services/analysisService.js';
import { markRealDeviceIngest } from '../services/simulatorService.js';

const lastAlertLogAt = new Map();

async function resolveSelectedDevice(repo, deviceIdQuery) {
  const devices = await repo.listDevices({
    includeInactive: false,
    onlyAssignedActive: true,
  });
  if (devices.length === 0) {
    return { activeDevice: null, devices: [] };
  }
  if (deviceIdQuery) {
    const matched = devices.find(
      (d) => d.id === deviceIdQuery || d.deviceCode.toUpperCase() === String(deviceIdQuery).toUpperCase()
    );
    if (matched) return { activeDevice: matched, devices };
  }
  return { activeDevice: devices[0] || null, devices };
}

export async function getDashboardData(req, res, next) {
  try {
    const repo = getRepository();
    const { deviceId } = req.query;
    const { activeDevice, devices } = await resolveSelectedDevice(repo, deviceId);
    const settings = await repo.getSettings();

    let latestReading = null;
    let recentReadings = [];
    let analysis = null;
    const alerts = [];

    if (activeDevice) {
      latestReading = await repo.getLatestReading(activeDevice.id);
      const historyRes = await repo.getReadings({
        deviceId: activeDevice.id,
        isSimulated: latestReading?.isSimulated ?? null,
        rangeHours: 6,
        limit: 40,
        order: 'ASC',
      });
      recentReadings = historyRes.readings;
      if (latestReading) {
        analysis = analyzeEnvironment(latestReading, recentReadings, settings);
        if (analysis?.isRaining && settings.rainAlertEnabled !== false) {
          alerts.push(
            `${analysis.rainStatus} terdeteksi (${analysis.rainPercent}% / ${latestReading.rainRaw ?? 0} ADC)`
          );
        }
        if (latestReading.temperature > settings.tempMaxThreshold) {
          alerts.push(
            `Suhu ${latestReading.temperature}°C melebihi batas atas (${settings.tempMaxThreshold}°C)`
          );
        } else if (latestReading.temperature < settings.tempMinThreshold) {
          alerts.push(
            `Suhu ${latestReading.temperature}°C di bawah batas minimum (${settings.tempMinThreshold}°C)`
          );
        }
        if (latestReading.humidity > settings.humidityMaxThreshold) {
          alerts.push(
            `Kelembapan ${latestReading.humidity}% melebihi batas atas (${settings.humidityMaxThreshold}%)`
          );
        }
      }
    }

    res.json({
      success: true,
      data: {
        activeDevice,
        devices,
        latestReading,
        recentReadings,
        analysis,
        alerts,
        isSimulated: Boolean(latestReading?.isSimulated),
        storageDriver: repo.driver,
        sendIntervalSeconds: settings.sendIntervalSeconds,
        serverTime: new Date().toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getLiveMonitoringData(req, res, next) {
  try {
    const repo = getRepository();
    const { deviceId, range = '6' } = req.query;
    const allowedRanges = [1, 6, 12, 24];
    const parsedRange = Number(range);
    const rangeHours = allowedRanges.includes(parsedRange) ? parsedRange : 6;

    const { activeDevice } = await resolveSelectedDevice(repo, deviceId);
    const settings = await repo.getSettings();

    let latestReading = null;
    let readings = [];
    if (activeDevice) {
      latestReading = await repo.getLatestReading(activeDevice.id);
      const resData = await repo.getReadings({
        deviceId: activeDevice.id,
        isSimulated: latestReading?.isSimulated ?? null,
        rangeHours,
        limit: 240,
        order: 'ASC',
      });
      readings = resData.readings;
    }

    res.json({
      success: true,
      data: {
        device: activeDevice,
        latestReading,
        readings,
        rangeHours,
        isSimulated: Boolean(latestReading?.isSimulated),
        thresholds: {
          tempMinThreshold: settings.tempMinThreshold,
          tempMaxThreshold: settings.tempMaxThreshold,
          humidityMinThreshold: settings.humidityMinThreshold,
          humidityMaxThreshold: settings.humidityMaxThreshold,
          rainDrizzleThreshold: settings.rainDrizzleThreshold ?? 900,
          rainHeavyThreshold: settings.rainHeavyThreshold ?? 2600,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getHistoricalData(req, res, next) {
  try {
    const repo = getRepository();
    const isAdmin = req.user?.role === 'admin';
    const { deviceId, startDate, endDate, limit } = req.query;

    // Pembatasan akses backend: User/Publik hanya memperoleh ringkasan riwayat 24 jam terakhir (maks 50 baris)
    const maxRows = isAdmin ? Math.max(1, Math.min(2000, Math.floor(Number(limit) || 500))) : 50;
    const now = new Date();
    const publicFloor = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    let effectiveStart = startDate ? new Date(startDate) : null;
    if (!isAdmin) {
      if (!effectiveStart || Number.isNaN(effectiveStart.getTime()) || effectiveStart < publicFloor) {
        effectiveStart = publicFloor;
      }
    }

    if (effectiveStart && Number.isNaN(effectiveStart.getTime())) return res.status(400).json({ success: false, message: 'Tanggal awal tidak valid.' });
    let effectiveEnd = endDate ? new Date(endDate) : null;
    if (effectiveEnd && Number.isNaN(effectiveEnd.getTime())) {
      effectiveEnd = null;
    }

    let resolvedDeviceId = null;
    if (deviceId && deviceId !== 'all') {
      const dev = (await repo.getDeviceById(deviceId)) || (await repo.getDeviceByCode(deviceId));
      if (!dev) return res.status(404).json({ success: false, message: 'Perangkat tidak ditemukan.' });
      resolvedDeviceId = dev.id;
    }

    const result = await repo.getReadings({
      deviceId: resolvedDeviceId,
      startDate: effectiveStart ? effectiveStart.toISOString() : null,
      endDate: effectiveEnd ? effectiveEnd.toISOString() : null,
      limit: maxRows,
      order: 'DESC',
    });

    res.json({
      success: true,
      data: {
        readings: result.readings,
        stats: result.stats,
        isPublicSummary: !isAdmin,
        totalAvailable: result.totalAvailable,
        appliedLimits: {
          maxRows,
          maxHours: isAdmin ? null : 24,
        },
        isSimulated: result.readings.some((r) => r.isSimulated),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function exportHistoricalCsv(req, res, next) {
  try {
    const repo = getRepository();
    const { deviceId, startDate, endDate } = req.query;

    let resolvedDeviceId = null;
    if (deviceId && deviceId !== 'all') {
      const dev = (await repo.getDeviceById(deviceId)) || (await repo.getDeviceByCode(deviceId));
      if (!dev) return res.status(404).json({ success: false, message: 'Perangkat tidak ditemukan.' });
      resolvedDeviceId = dev.id;
    }

    const result = await repo.getReadings({
      deviceId: resolvedDeviceId,
      startDate: startDate || null,
      endDate: endDate || null,
      limit: 5000,
      order: 'DESC',
    });

    const header = [
      'ID',
      'Waktu Pencatatan',
      'Device ID',
      'Nama Perangkat',
      'Lokasi Pemasangan',
      'Suhu (C)',
      'Kelembapan (%)',
      'Mode LDR',
      'Kode Cahaya (0-4095; digital 0/4095)',
      'Cahaya Relatif (%) - analog saja',
      'Kategori Cahaya',
      'Sensor Hujan ADC (0-4095)',
      'Kebasahan Pelat (%)',
      'Status Hujan',
      'Indikasi Kondisi Lingkungan',
      'Sumber Data',
    ];

    const escapeCsv = (v) => {
      let str = String(v ?? '');
      if (/^[=+@\-\t\r]/.test(str) && typeof v !== 'number') str = "'" + str;
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const lines = [
      header.join(','),
      ...result.readings.map((r) =>
        [
          r.id,
          r.recordedAt,
          r.deviceCode,
          r.deviceName,
          r.locationName,
          r.temperature,
          r.humidity,
          r.lightMode || 'legacy',
          r.lightRaw,
          r.lightMode === 'analog' ? r.lightPercent : '',
          r.lightCategory,
          r.rainRaw ?? 0,
          r.rainPercent ?? 0,
          r.rainStatus || 'Kering',
          r.environmentCondition,
          r.isSimulated ? 'Data Simulasi' : 'Sensor ESP32 Aktual',
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ];

    const filename = `weathersense-riwayat-${new Date().toISOString().slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send('\uFEFF' + lines.join('\r\n'));
  } catch (err) {
    next(err);
  }
}

export async function getEnvironmentAnalysis(req, res, next) {
  try {
    const repo = getRepository();
    const { deviceId } = req.query;
    const { activeDevice } = await resolveSelectedDevice(repo, deviceId);
    const settings = await repo.getSettings();

    if (!activeDevice) {
      return res.json({
        success: true,
        data: { device: null, latestReading: null, analysis: null, trendReadings: [] },
      });
    }

    const latestReading = await repo.getLatestReading(activeDevice.id);
    const trendRes = await repo.getReadings({
      deviceId: activeDevice.id,
      isSimulated: latestReading?.isSimulated ?? null,
      rangeHours: 12,
      limit: 96,
      order: 'ASC',
    });

    const analysis = analyzeEnvironment(latestReading, trendRes.readings, settings);

    res.json({
      success: true,
      data: {
        device: activeDevice,
        latestReading,
        analysis,
        trendReadings: trendRes.readings,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Endpoint Ingesti HTTP REST API untuk ESP32 DevKit V1
 * Format JSON:
 * {
 *   "device_id": "WEATHER-001",
 *   "temperature": 29.5,
 *   "humidity": 75,
 *   "light_raw": 2150
 * }
 */
export async function ingestSensorData(req, res, next) {
  try {


    const {
      device_id: deviceCode,
      temperature,
      humidity,
      light_raw: lightRaw,
      light_mode: lightMode,
      rain_raw: rainRaw = 0,
    } = req.body;
    const repo = getRepository();

    // Auto-discovery: ESP32 yang menyala & mengirim data otomatis terdeteksi & berstatus terhubung
    const { device, isNew } = await repo.upsertDiscoveredDevice({ deviceCode });

    if (!device.isActive || device.status === 'maintenance') {
      return res.status(403).json({
        success: false,
        message: `Perangkat "${deviceCode}" sedang dinonaktifkan oleh Admin.`,
      });
    }

    const settings = await repo.getSettings();
    const { lightPercent, lightCategory } = classifyLight(lightRaw, settings, lightMode);
    const { rainPercent, rainStatus, isRaining } = classifyRain(rainRaw, settings);
    const environmentCondition = classifyEnvironmentPoint(
      temperature,
      humidity,
      lightRaw,
      settings,
      rainRaw, lightMode
    );

    markRealDeviceIngest(device.id);

    const inserted = await repo.insertReading({
      deviceId: device.id,
      temperature: Number(temperature),
      humidity: Number(humidity),
      lightMode,
      lightRaw: Math.round(Number(lightRaw)),
      lightPercent,
      lightCategory,
      rainRaw: Math.round(Number(rainRaw)),
      rainPercent,
      rainStatus,
      environmentCondition,
      isSimulated: false,
    });

    // Catat event bila melebihi ambang batas sensor atau terdeteksi hujan (cooldown 60 dtk agar tidak spam log)
    const alerts = [];
    if (isRaining && settings.rainAlertEnabled !== false) {
      alerts.push(`${rainStatus} terdeteksi (${rainPercent}% / ${Math.round(Number(rainRaw))} ADC)`);
    }
    if (temperature > settings.tempMaxThreshold) {
      alerts.push(`Suhu ${temperature}°C melebihi batas atas (${settings.tempMaxThreshold}°C)`);
    } else if (temperature < settings.tempMinThreshold) {
      alerts.push(`Suhu ${temperature}°C di bawah batas minimum (${settings.tempMinThreshold}°C)`);
    }
    if (humidity > settings.humidityMaxThreshold) {
      alerts.push(`Kelembapan ${humidity}% melebihi batas atas (${settings.humidityMaxThreshold}%)`);
    }

    const recentRes = await repo.getReadings({
      deviceId: device.id,
      isSimulated: false,
      rangeHours: 2,
      limit: 40,
      order: 'ASC',
      skipStats: true,
    });
    const analysis = analyzeEnvironment(inserted, recentRes.readings, settings);

    // Pancarkan ke seluruh klien frontend SEGERA (zero delay sebelum penulisan log event sekunder)
    const io = req.app.get('io');
    if (io) {
      io.emit('sensor:update', {
        reading: inserted,
        device,
        analysis,
        alerts,
      });
    }
    if (io && isNew) io.emit('device:updated', { action: 'discovered', device });

    // Respons HTTP dikirim secepat mungkin ke ESP32
    res.status(201).json({
      success: true,
      message: 'Data sensor ESP32 berhasil diterima dan disimpan.',
      data: {
        reading: inserted,
        sendIntervalSeconds: settings.sendIntervalSeconds,
      },
    });

    // Penulisan audit log alert dilakukan di background setelah respons & socket emit terkirim
    if (alerts.length > 0 && settings.notificationsEnabled) {
      const nowMs = Date.now();
      const lastAlertMs = lastAlertLogAt.get(device.id) || 0;
      if (nowMs - lastAlertMs >= 60_000) {
        lastAlertLogAt.set(device.id, nowMs);
        repo
          .insertEvent(
            device.id,
            isRaining ? 'ALERT_RAIN' : 'ALERT_THRESHOLD',
            `Peringatan pada ${device.deviceCode}: ${alerts.join('; ')}.`,
            { temperature, humidity, lightRaw, rainRaw, rainStatus }
          )
          .catch(() => {});
      }
    }
  } catch (err) {
    next(err);
  }
}

