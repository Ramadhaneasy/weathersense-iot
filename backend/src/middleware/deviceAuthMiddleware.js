import { timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';

function readDeviceKeys() {
  const keys = JSON.parse(env.deviceKeysJson || '{}');
  if (!keys || Array.isArray(keys) || typeof keys !== 'object' ||
      Object.entries(keys).some(([code, key]) => !/^[A-Z0-9_-]{3,64}$/.test(code) || typeof key !== 'string' || key.length < 32)) {
    throw new Error('DEVICE_KEYS_JSON harus berupa objek DEVICE_ID huruf kapital dengan kunci minimal 32 karakter.');
  }
  return keys;
}

export function validateDeviceAuthConfig() {
  const keys = readDeviceKeys();
  if (env.nodeEnv === 'production' && !Object.keys(keys).length) {
    throw new Error('Production membutuhkan DEVICE_KEYS_JSON dengan kunci per perangkat.');
  }
  if (env.nodeEnv === 'production' && (env.jwtSecret.length < 32 || env.jwtSecret.startsWith('ganti_'))) {
    throw new Error('Production membutuhkan JWT_SECRET acak minimal 32 karakter.');
  }
}

export function requireDeviceKey(req, res, next) {
  const keys = readDeviceKeys();
  const code = String(req.body.device_id || '').trim().toUpperCase();
  const configured = Object.keys(keys).length > 0;
  const expected = configured ? (Object.hasOwn(keys, code) ? keys[code] : null) : env.deviceIngestKey;
  if (!configured && !expected && env.nodeEnv !== 'production' && env.allowUnauthenticatedDevices) return next();
  const supplied = req.get('X-Device-Key') || '';
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected || '');
  if (!expected || a.length !== b.length || !timingSafeEqual(a, b)) {
    return res.status(401).json({success: false, message: 'Kunci perangkat tidak valid.'});
  }
  next();
}
