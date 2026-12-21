import { requireDeviceKey } from '../middleware/deviceAuthMiddleware.js';
import { Router } from 'express';
import { z } from 'zod';
import {
  deviceHeartbeat,
  listPublicDevices,
  listAllDevices,
  getDeviceDetail,
  createDevice,
  updateDevice,
  toggleDeviceStatus,
  deleteDevice,
} from '../controllers/deviceController.js';
import { optionalAuth, requireAuth, requireAdmin } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';

const router = Router();

const nullableCoord = (min, max, label) =>
  z.preprocess(
    (val) => (val === '' || val === null || val === undefined ? null : Number(val)),
    z.number().min(min, `${label} minimal ${min}`).max(max, `${label} maksimal ${max}`).nullable()
  );

const createDeviceSchema = z.object({
  deviceCode: z
    .string()
    .trim()
    .min(3, 'Device ID minimal 3 karakter.')
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/, 'Device ID hanya boleh berisi huruf, angka, tanda hubung (-), atau garis bawah (_).'),
  name: z.string().trim().min(3, 'Nama perangkat minimal 3 karakter.').max(140),
  locationName: z.string().trim().max(180).optional().default(''),
  address: z.string().trim().max(500).optional().default(''),
  latitude: nullableCoord(-90, 90, 'Latitude').optional(),
  longitude: nullableCoord(-180, 180, 'Longitude').optional(),
  description: z.string().trim().max(1000).optional().default(''),
  sensors: z
    .array(z.string().trim().min(2))
    .min(1, 'Minimal pilih atau isi satu jenis sensor.'),
  status: z.enum(['online', 'offline', 'maintenance', 'inactive']).optional().default('offline'),
});

const updateDeviceSchema = createDeviceSchema.omit({ deviceCode: true }).extend({
  isActive: z.boolean().optional(),
});

const statusToggleSchema = z.object({
  isActive: z.boolean(),
});

const heartbeatSchema = z.object({
  device_id: z.string().trim().min(3, 'device_id wajib diisi.').max(64).regex(/^[A-Za-z0-9_-]+$/),
  name: z.string().trim().max(140).optional(),
  sensors: z.array(z.string().trim().min(2)).optional(),
});

// Auto-discovery heartbeat dari ESP32
router.post('/heartbeat', validateBody(heartbeatSchema), requireDeviceKey, deviceHeartbeat);

// Read-only publik
router.get('/public', listPublicDevices);
router.get('/:id', optionalAuth, getDeviceDetail);

// Manajemen Perangkat khusus Admin (terproteksi autentikasi + otorisasi di backend)
router.get('/', requireAuth, requireAdmin, listAllDevices);
router.post('/', requireAuth, requireAdmin, validateBody(createDeviceSchema), createDevice);
router.put('/:id', requireAuth, requireAdmin, validateBody(updateDeviceSchema), updateDevice);
router.patch('/:id/status', requireAuth, requireAdmin, validateBody(statusToggleSchema), toggleDeviceStatus);
router.delete('/:id', requireAuth, requireAdmin, deleteDevice);

export default router;

