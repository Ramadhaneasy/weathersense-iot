import { validateDeviceAuthConfig } from './middleware/deviceAuthMiddleware.js';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { env } from './config/env.js';
import { createApp } from './app.js';
import { initializeRepository } from './models/repository.js';
import { registerSocketHandlers } from './sockets/socketHandler.js';
import { startSimulator, stopSimulator } from './services/simulatorService.js';
import { closePool } from './config/database.js';
import { flushSimulationStoreSync } from './models/simulationRepository.js';

async function bootstrap() {
  validateDeviceAuthConfig();
  await initializeRepository();

  const app = createApp();
  const httpServer = http.createServer(app);
  // Keep-Alive agar ESP32 dapat memakai ulang koneksi TCP tanpa handshake berulang
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.clientUrl.split(',').map((s) => s.trim()),
      methods: ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
    perMessageDeflate: false, // Matikan kompresi per-paket agar latensi JSON kecil < 1ms
    pingInterval: 10000,
    pingTimeout: 5000,
  });

  app.set('io', io);
  registerSocketHandlers(io);
  await startSimulator(io);

  httpServer.listen(env.port, () => {
    console.log(`[WeatherSense] Backend API & Socket.IO aktif di http://localhost:${env.port}`);
  });

  const shutdown = async () => {
    console.log('\n[WeatherSense] Menghentikan server...');
    stopSimulator();
    flushSimulationStoreSync();
    io.close();
    httpServer.close(async () => {
      await closePool();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[WeatherSense] Gagal menjalankan server:', err);
  process.exit(1);
});

