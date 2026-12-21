import { env } from '../config/env.js';
import { getRepository, isDatabaseConnected } from '../models/repository.js';
import { restartSimulatorSchedule } from '../services/simulatorService.js';

export async function getAdminSettings(_req, res, next) {
  try {
    const repo = getRepository();
    const [settings, metrics] = await Promise.all([repo.getSettings(), repo.getSystemMetrics()]);

    res.json({
      success: true,
      data: {
        settings,
        systemInfo: {
          appName: 'WeatherSense — IoT Mini Weather Station',
          version: '1.0.0',
          storageDriver: repo.driver,
          databaseConnected: isDatabaseConnected(),
          simulationActive: env.enableSimulator && settings.simulationEnabled,
          activeDevices: metrics.activeDevices,
          totalDevices: metrics.totalDevices,
          totalReadings: metrics.totalReadings,
          uptimeSeconds: Math.round(process.uptime()),
          nodeVersion: process.version,
          externalWeatherApi: 'Tidak digunakan (100% sensor lokal DHT11, LDR & Raindrop MH-RD)',
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminSettings(req, res, next) {
  try {
    const repo = getRepository();
    const payload = req.body;

    if (payload.tempMinThreshold >= payload.tempMaxThreshold) {
      return res.status(400).json({
        success: false,
        message: 'Ambang batas suhu minimum harus lebih kecil dari ambang batas suhu maksimum.',
      });
    }
    if (payload.humidityMinThreshold >= payload.humidityMaxThreshold) {
      return res.status(400).json({
        success: false,
        message: 'Ambang batas kelembapan minimum harus lebih kecil dari batas maksimum.',
      });
    }
    if (payload.lightDarkThreshold >= payload.lightBrightThreshold) {
      return res.status(400).json({
        success: false,
        message: 'Ambang batas cahaya gelap (ADC) harus lebih kecil dari batas cahaya terang.',
      });
    }
    if (payload.rainDrizzleThreshold >= payload.rainHeavyThreshold) {
      return res.status(400).json({
        success: false,
        message: 'Ambang batas gerimis (ADC) harus lebih kecil dari batas hujan deras.',
      });
    }

    const updated = await repo.updateSettings(payload);
    await restartSimulatorSchedule();

    const io = req.app.get('io');
    if (io) io.emit('settings:updated', { settings: updated });

    res.json({
      success: true,
      message: 'Pengaturan sistem WeatherSense berhasil disimpan.',
      data: { settings: updated },
    });
  } catch (err) {
    next(err);
  }
}

