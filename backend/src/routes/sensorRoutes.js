import { requireDeviceKey } from '../middleware/deviceAuthMiddleware.js';
import { Router } from 'express';
import { z } from 'zod';
import {
  getDashboardData,
  getLiveMonitoringData,
  getHistoricalData,
  exportHistoricalCsv,
  getEnvironmentAnalysis,
  ingestSensorData,
} from '../controllers/sensorController.js';
import { optionalAuth, requireAuth, requireAdmin } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';

const router = Router();

const ingestSchema = z.object({
  device_id: z.string().trim().min(3, 'device_id tidak valid.').max(64).regex(/^[A-Za-z0-9_-]+$/),
  temperature: z.number().min(-40, 'Nilai suhu di luar rentang sensor.').max(100),
  humidity: z.number().min(0, 'Kelembapan harus antara 0-100%.').max(100),
  light_mode: z.enum(['digital', 'analog', 'legacy']).default('legacy'),
  light_raw: z.number().int().min(0, 'light_raw harus antara 0-4095.').max(4095),
  rain_raw: z.number().int().min(0, 'rain_raw harus antara 0-4095.').max(4095).optional().default(0),
}).refine(data => data.light_mode !== 'digital' || [0, 4095].includes(data.light_raw), { path: ['light_raw'], message: 'Mode digital hanya menerima 0 (gelap) atau 4095 (terang).' });

// Read-only publik & Admin
router.get('/dashboard', getDashboardData);
router.get('/live', getLiveMonitoringData);
router.get('/analysis', getEnvironmentAnalysis);
router.get('/history', optionalAuth, getHistoricalData);

// Ekspor penuh CSV: khusus Admin
router.get('/export', requireAuth, requireAdmin, exportHistoricalCsv);

// Ingesti data langsung dari ESP32 DevKit V1
router.post('/ingest', validateBody(ingestSchema), requireDeviceKey, ingestSensorData);

export default router;

