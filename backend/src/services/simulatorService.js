import { env } from '../config/env.js';
import { getRepository } from '../models/repository.js';
import {
  classifyLight,
  classifyRain,
  classifyEnvironmentPoint,
  analyzeEnvironment,
} from './analysisService.js';

let timerHandle = null;
let tickRunning = false;
let ioRef = null;
const lastRealIngestAt = new Map();

export function markRealDeviceIngest(deviceId) {
  lastRealIngestAt.set(deviceId, Date.now());
}

export function isDeviceReceivingRealData(deviceId) {
  const ts = lastRealIngestAt.get(deviceId);
  if (!ts) return false;
  return Date.now() - ts < 60_000;
}

/**
 * Ketika Admin baru memasangkan perangkat ESP32 ke sebuah lokasi aktif,
 * jika mode simulasi aktif dan perangkat belum memiliki pembacaan sama sekali,
 * buat baseline simulasi 6 jam terakhir berlabel isSimulated=true agar grafik siap ditampilkan
 * (otomatis tergantikan saat ESP32 asli mengirim data).
 */
export async function seedInitialSimulationForDevice(deviceId, io = ioRef) {
  try {
    const repo = getRepository();
    const settings = await repo.getSettings();
    if (!env.enableSimulator || !settings.simulationEnabled) return;

    const device = await repo.getDeviceById(deviceId);
    if (!device || device.lastSeenAt) return;
    const existing = await repo.getLatestReading(deviceId);
    if (existing) return;

    const now = Date.now();
    const points = 24; // 6 jam terakhir setiap 15 menit
    let lastInserted = null;

    for (let i = points; i >= 1; i--) {
      const ts = new Date(now - i * 15 * 60 * 1000);
      const hour = ts.getHours() + ts.getMinutes() / 60;
      const solarWave = Math.max(0, Math.sin(((hour - 6) / 12) * Math.PI));

      const temperature = Number((24.4 + solarWave * 7.1 + Math.sin(i * 0.6) * 0.5).toFixed(1));
      const humidity = Number(
        Math.min(95, Math.max(40, 81 - solarWave * 20 + Math.cos(i * 0.5) * 2.2)).toFixed(1)
      );
      const lightRaw = Math.round(
        Math.min(4040, Math.max(120, 260 + solarWave * 3100 + Math.sin(i * 1.1) * 160))
      );
      const rainWave = Math.max(0, Math.sin(i * 0.45 - 1.2));
      const rainRaw =
        humidity >= 79 && rainWave > 0.65
          ? Math.round(Math.min(3400, 600 + rainWave * 2100))
          : Math.round(Math.max(0, Math.random() * 140));

      const { lightPercent, lightCategory } = classifyLight(lightRaw, settings);
      const { rainPercent, rainStatus } = classifyRain(rainRaw, settings);
      const environmentCondition = classifyEnvironmentPoint(
        temperature,
        humidity,
        lightRaw,
        settings,
        rainRaw
      );

      lastInserted = await repo.insertReading({
        deviceId,
        temperature,
        humidity,
        lightMode: 'analog',
        lightRaw,
        lightPercent,
        lightCategory,
        rainRaw,
        rainPercent,
        rainStatus,
        environmentCondition,
        isSimulated: true,
        recordedAt: ts.toISOString(),
      });
    }



    if (io && lastInserted) {
      const recentRes = await repo.getReadings({ deviceId, rangeHours: 2, limit: 40, order: 'ASC' });
      const analysis = analyzeEnvironment(lastInserted, recentRes.readings, settings);
      io.emit('sensor:update', {
        reading: lastInserted,
        device: await repo.getDeviceById(deviceId),
        analysis,
      });
    }
  } catch (err) {
    console.error('[Simulator] Gagal membuat baseline simulasi awal:', err.message);
  }
}

async function generateSimulatedTick() {
  if (tickRunning) return;
  tickRunning = true;
  try {
    const repo = getRepository();
    const settings = await repo.getSettings();
    if (!env.enableSimulator || !settings.simulationEnabled) return;

    // Hanya jalankan simulasi pada ESP32 yang SUDAH dipasang oleh Admin ke lokasi aktif
    const assignedDevices = await repo.listDevices({
      includeInactive: false,
      onlyAssignedActive: true,
    });
    const activeDevices = assignedDevices.filter((d) => d.isActive && d.status !== 'maintenance');
    if (activeDevices.length === 0) return;

    const now = new Date();
    const hour = now.getHours() + now.getMinutes() / 60;
    const solarWave = Math.max(0, Math.sin(((hour - 6) / 12) * Math.PI));

    for (const dev of activeDevices) {
      if (dev.lastSeenAt || isDeviceReceivingRealData(dev.id)) continue;

      const latest = await repo.getLatestReading(dev.id);
      if (latest && !latest.isSimulated) continue;
      const baseTemp = latest ? latest.temperature : 26.5 + solarWave * 4.5;
      const baseHum = latest ? latest.humidity : 76 - solarWave * 15;
      const baseLight = latest ? latest.lightRaw : Math.round(350 + solarWave * 2800);

      const targetTemp = 24.4 + solarWave * 7.2 + (dev.deviceCode === 'WEATHER-002' ? 1.2 : 0);
      const targetHum = 81 - solarWave * 20 + (dev.deviceCode === 'WEATHER-002' ? 4.5 : 0);
      const targetLight = 280 + solarWave * 3150;

      const temperature = Number(
        Math.min(
          42,
          Math.max(16, baseTemp + (targetTemp - baseTemp) * 0.14 + (Math.random() - 0.5) * 0.45)
        ).toFixed(1)
      );

      const humidity = Number(
        Math.min(
          97,
          Math.max(32, baseHum + (targetHum - baseHum) * 0.14 + (Math.random() - 0.5) * 1.4)
        ).toFixed(1)
      );

      const lightRaw = Math.round(
        Math.min(
          4095,
          Math.max(80, baseLight + (targetLight - baseLight) * 0.18 + (Math.random() - 0.5) * 140)
        )
      );

      const baseRain = latest ? Number(latest.rainRaw ?? 0) : 40;
      const shouldShower = humidity > 78 && Math.random() < 0.18;
      const targetRain = shouldShower
        ? 1100 + Math.random() * 1900
        : baseRain > 400
        ? baseRain * 0.72
        : Math.random() * 90;
      const rainRaw = Math.round(
        Math.min(4095, Math.max(0, baseRain + (targetRain - baseRain) * 0.3 + (Math.random() - 0.5) * 80))
      );

      const { lightPercent, lightCategory } = classifyLight(lightRaw, settings);
      const { rainPercent, rainStatus, isRaining } = classifyRain(rainRaw, settings);
      const environmentCondition = classifyEnvironmentPoint(
        temperature,
        humidity,
        lightRaw,
        settings,
        rainRaw
      );

      if ((await repo.getDeviceById(dev.id))?.lastSeenAt || isDeviceReceivingRealData(dev.id)) continue;
      const inserted = await repo.insertReading({
        deviceId: dev.id,
        temperature,
        humidity,
        lightMode: 'analog',
        lightRaw,
        lightPercent,
        lightCategory,
        rainRaw,
        rainPercent,
        rainStatus,
        environmentCondition,
        isSimulated: true,
      });



      const alerts = [];
      if (isRaining && settings.rainAlertEnabled !== false) {
        alerts.push(`${rainStatus} terdeteksi (${rainPercent}% / ${rainRaw} ADC)`);
      }
      if (temperature > settings.tempMaxThreshold) {
        alerts.push(`Suhu ${temperature}°C melebihi batas atas (${settings.tempMaxThreshold}°C)`);
      }
      if (humidity > settings.humidityMaxThreshold) {
        alerts.push(`Kelembapan ${humidity}% melebihi batas atas (${settings.humidityMaxThreshold}%)`);
      }

      const recentRes = await repo.getReadings({ deviceId: dev.id, rangeHours: 2, limit: 40, order: 'ASC' });
      const analysis = analyzeEnvironment(inserted, recentRes.readings, settings);

      if (ioRef && !(await repo.getDeviceById(dev.id))?.lastSeenAt && !isDeviceReceivingRealData(dev.id)) {
        ioRef.emit('sensor:update', {
          reading: inserted,
          device: await repo.getDeviceById(dev.id),
          analysis,
          alerts,
        });
      }
    }
  } catch (err) {
    console.error('[Simulator] Gagal memproses tick simulasi:', err.message);
  } finally { tickRunning = false; }
}

export async function startSimulator(io) {
  ioRef = io;
  await restartSimulatorSchedule();
}

export async function restartSimulatorSchedule() {
  if (timerHandle) {
    clearInterval(timerHandle);
    timerHandle = null;
  }

  const repo = getRepository();
  const settings = await repo.getSettings();
  if (!env.enableSimulator || !settings.simulationEnabled) {
    console.log('[Simulator] Mode simulasi dinonaktifkan melalui pengaturan sistem.');
    return;
  }

  const intervalMs = Math.max(3000, env.simulationIntervalMs, Number(settings.sendIntervalSeconds || 5) * 1000);
  timerHandle = setInterval(generateSimulatedTick, intervalMs);
  console.log(
    `[Simulator] Generator data simulasi siaga setiap ${intervalMs / 1000} detik (hanya aktif untuk lokasi yang sudah dipilih Admin).`
  );
}

export function stopSimulator() {
  if (timerHandle) {
    clearInterval(timerHandle);
    timerHandle = null;
  }
}
