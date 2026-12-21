import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL || '',
  pgHost: process.env.PGHOST || 'localhost',
  pgPort: Number(process.env.PGPORT || 5432),
  pgUser: process.env.PGUSER || 'postgres',
  pgPassword: process.env.PGPASSWORD || '',
  pgDatabase: process.env.PGDATABASE || 'weathersense',
  storageMode: (process.env.STORAGE_MODE || 'auto').toLowerCase(),
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  jwtRememberExpiresIn: process.env.JWT_REMEMBER_EXPIRES_IN || '7d',
  adminInitialName: process.env.ADMIN_INITIAL_NAME || 'Administrator WeatherSense',
  adminInitialUsername: process.env.ADMIN_INITIAL_USERNAME || 'admin',
  adminInitialEmail: process.env.ADMIN_INITIAL_EMAIL || 'admin@weathersense.local',
  adminInitialPassword: process.env.ADMIN_INITIAL_PASSWORD || 'admin@123',
  deviceIngestKey: process.env.DEVICE_INGEST_KEY || '',
  localMaxReadings: Math.max(3500, Number(process.env.LOCAL_MAX_READINGS) || 3500),
  allowUnauthenticatedDevices: process.env.ALLOW_UNAUTHENTICATED_DEVICES === 'true',
  deviceKeysJson: process.env.DEVICE_KEYS_JSON || '',
  enableSimulator: String(process.env.ENABLE_SIMULATOR ?? 'false').toLowerCase() === 'true',
  simulationIntervalMs: Math.max(2000, Number(process.env.SIMULATION_INTERVAL_MS || 5000)),
};

