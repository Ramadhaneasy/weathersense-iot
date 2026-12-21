import { getRepository } from '../models/repository.js';

/**
 * Endpoint Heartbeat ESP32 (Auto-Discovery)
 * ESP32 yang menyala cukup kirim POST /api/devices/heartbeat { device_id, name?, sensors? }
 * agar langsung muncul di daftar "ESP32 Terhubung" pada Manajemen Lokasi Admin.
 */
export async function deviceHeartbeat(req, res, next) {
  try {


    const { device_id: deviceCode, name, sensors } = req.body;
    const { device, isNew, reconnected } = await getRepository().upsertDiscoveredDevice({
      deviceCode,
      name,
      sensors,
    });

    if (!device.isActive || device.status === 'maintenance') return res.status(403).json({success: false, message: 'Perangkat tidak aktif atau sedang maintenance.'});

    // Hanya broadcast device:updated jika perangkat baru ditemukan atau baru tersambung ulang
    // (mencegah badai refetch HTTP setiap 30 detik pada seluruh browser klien)
    const io = req.app.get('io');
    if (io && (isNew || reconnected)) {
      io.emit('device:updated', {
        action: isNew ? 'discovered' : 'heartbeat',
        device,
      });
    }

    res.json({
      success: true,
      message: `Heartbeat dari ${device.deviceCode} diterima.`,
      data: { device, isNew },
    });
  } catch (err) {
    next(err);
  }
}

export async function listPublicDevices(_req, res, next) {
  try {
    const devices = await getRepository().listDevices({
      includeInactive: false,
      onlyAssignedActive: true,
    });
    res.json({
      success: true,
      data: { devices },
    });
  } catch (err) {
    next(err);
  }
}

export async function listAllDevices(_req, res, next) {
  try {
    const devices = await getRepository().listDevices({ includeInactive: true });
    res.json({
      success: true,
      data: { devices },
    });
  } catch (err) {
    next(err);
  }
}

export async function getDeviceDetail(req, res, next) {
  try {
    const { id } = req.params;
    const repo = getRepository();
    const device = (await repo.getDeviceById(id)) || (await repo.getDeviceByCode(id));

    if (!device) {
      return res.status(404).json({
        success: false,
        message: 'Perangkat tidak ditemukan.',
      });
    }

    const isAdmin = req.user?.role === 'admin';
    if (!device.isActive && !isAdmin) {
      return res.status(404).json({
        success: false,
        message: 'Perangkat tidak tersedia untuk tampilan publik.',
      });
    }

    const [latestReading, recentRes, events] = await Promise.all([
      repo.getLatestReading(device.id),
      repo.getReadings({ deviceId: device.id, rangeHours: 24, limit: 48, order: 'ASC' }),
      isAdmin ? repo.getEventsByDevice(device.id, 25) : Promise.resolve([]),
    ]);

    res.json({
      success: true,
      data: {
        device,
        latestReading,
        recentReadings: recentRes.readings,
        stats24h: recentRes.stats,
        events,
        isSimulated: Boolean(latestReading?.isSimulated),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function createDevice(req, res, next) {
  try {
    const repo = getRepository();
    const created = await repo.createDevice(req.body, req.user.id);

    const io = req.app.get('io');
    if (io) io.emit('device:updated', { action: 'created', device: created });

    res.status(201).json({
      success: true,
      message: `Perangkat "${created.name}" (${created.deviceCode}) berhasil ditambahkan.`,
      data: { device: created },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateDevice(req, res, next) {
  try {
    const { id } = req.params;
    const repo = getRepository();
    const updated = await repo.updateDevice(id, req.body, req.user.id);

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: 'Perangkat tidak ditemukan.',
      });
    }

    const io = req.app.get('io');
    if (io) io.emit('device:updated', { action: 'updated', device: updated });

    res.json({
      success: true,
      message: `Informasi perangkat "${updated.name}" dan lokasi pemasangan berhasil diperbarui. Seluruh data historis tetap aman.`,
      data: { device: updated },
    });
  } catch (err) {
    next(err);
  }
}

export async function toggleDeviceStatus(req, res, next) {
  try {
    const { id } = req.params;
    const { isActive } = req.body;
    const repo = getRepository();
    const updated = await repo.setDeviceActiveStatus(id, Boolean(isActive), req.user.id);

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: 'Perangkat tidak ditemukan.',
      });
    }

    const io = req.app.get('io');
    if (io) io.emit('device:updated', { action: 'status_changed', device: updated });

    res.json({
      success: true,
      message: updated.isActive
        ? `Perangkat ${updated.deviceCode} berhasil diaktifkan kembali.`
        : `Perangkat ${updated.deviceCode} berhasil dinonaktifkan tanpa menghapus riwayat pengukuran.`,
      data: { device: updated },
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteDevice(req, res, next) {
  try {
    const { id } = req.params;
    const repo = getRepository();
    const result = await repo.deleteDevice(id);

    if (!result.deleted && result.reason === 'NOT_FOUND') {
      return res.status(404).json({
        success: false,
        message: 'Perangkat tidak ditemukan.',
      });
    }

    if (!result.deleted && result.reason === 'HAS_HISTORY') {
      return res.status(409).json({
        success: false,
        message: `Perangkat ini memiliki ${result.readingCount} data riwayat pengukuran. Gunakan opsi "Nonaktifkan Perangkat" agar riwayat sensor tidak hilang.`,
      });
    }

    const io = req.app.get('io');
    if (io) io.emit('device:updated', { action: 'deleted', deviceId: id });

    res.json({
      success: true,
      message: 'Perangkat yang belum memiliki riwayat pengukuran berhasil dihapus.',
    });
  } catch (err) {
    next(err);
  }
}

