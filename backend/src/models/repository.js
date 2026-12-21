import { env } from '../config/env.js';
import { testDatabaseConnection } from '../config/database.js';
import { pgRepository } from './pgRepository.js';
import { simulationRepository, initSimulationStore } from './simulationRepository.js';

let activeRepo = null;
let dbConnected = false;

export async function initializeRepository() {
  if (env.nodeEnv === 'production' && env.storageMode !== 'postgres') throw new Error('Production wajib menggunakan STORAGE_MODE=postgres.');
  if (env.storageMode === 'simulation') {
    await initSimulationStore();
    activeRepo = simulationRepository;
    dbConnected = false;
    console.log('[Storage] Berjalan dalam mode simulasi lokal (STORAGE_MODE=simulation).');
    return activeRepo;
  }

  const probe = await testDatabaseConnection();
  if (probe.connected) {
    activeRepo = pgRepository;
    dbConnected = true;
    console.log('[Storage] Terhubung ke database PostgreSQL.');
    return activeRepo;
  }

  if (env.storageMode === 'postgres') {
    throw new Error(
      `Gagal terhubung ke PostgreSQL (${probe.error}). Periksa kredensial DATABASE_URL/PGPASSWORD pada backend/.env.`
    );
  }

  console.warn(
    `[Storage] PostgreSQL belum terhubung (${probe.error}). Beralih sementara ke penyimpanan simulasi lokal (semua data awal ditandai "Data Simulasi").`
  );
  await initSimulationStore();
  activeRepo = simulationRepository;
  dbConnected = false;
  return activeRepo;
}

export function getRepository() {
  if (!activeRepo) {
    throw new Error('Repository belum diinisialisasi.');
  }
  return activeRepo;
}

export function isDatabaseConnected() {
  return dbConnected;
}

