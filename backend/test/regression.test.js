import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { classifyLight, classifyRain, analyzeEnvironment } from '../src/services/analysisService.js';

test('LDR digital tidak bergantung pada ambang analog', () => {
  const thresholds = { lightDarkThreshold: 1, lightBrightThreshold: 4095 };
  assert.equal(classifyLight(0, thresholds, 'digital').lightCategory, 'Gelap');
  assert.equal(classifyLight(4095, thresholds, 'digital').lightCategory, 'Terang');
});
test('Raindrop melabeli kebasahan, bukan intensitas hujan', () => {
  assert.equal(classifyRain(0).rainStatus, 'Kering');
  assert.equal(classifyRain(900).rainStatus, 'Basah Ringan');
  assert.equal(classifyRain(1750).rainStatus, 'Basah Sedang');
  assert.equal(classifyRain(2600).rainStatus, 'Sangat Basah');
  assert.equal(classifyRain(100, {rainDrizzleThreshold: 100, rainHeavyThreshold: 400}).isRaining, true);
});
test('Analisis mengabaikan data simulasi saat menganalisis pembacaan aktual', () => {
  const current = { temperature: 29, humidity: 70, lightRaw: 4095, lightMode: 'digital', rainRaw: 0, recordedAt: new Date().toISOString(), isSimulated: false };
  const simulated = {...current, temperature: 15, isSimulated: true, recordedAt: new Date(Date.now()-1000).toISOString()};
  assert.equal(analyzeEnvironment(current, [simulated]).deltas.temperature, 0);
  assert.equal(analyzeEnvironment(current).lightLevelLabel, 'Terang');
});
test('API end-to-end mode JSON: autentikasi, validasi, auto discovery, login, lokasi, riwayat', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'weathersense-test-'));
  process.env.LOCAL_STORE_PATH = path.join(dir, 'test.json');
  process.env.STORAGE_MODE = 'simulation';
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test-only-jwt-key-12345678901234567890';
  process.env.ADMIN_INITIAL_EMAIL = 'test@example.invalid';
  process.env.ADMIN_INITIAL_USERNAME = 'admin';
  process.env.ADMIN_INITIAL_PASSWORD = 'test-only-password';
  const key = 'test-device-key-123456789012345678901234';
  process.env.DEVICE_KEYS_JSON = JSON.stringify({'WEATHER-001': key});
  const { initializeRepository, getRepository } = await import('../src/models/repository.js');
  const { createApp } = await import('../src/app.js');
  const { flushSimulationStoreSync } = await import('../src/models/simulationRepository.js');
  await initializeRepository();
  const app = createApp();
  let sensorEvent = null;
  app.set('io', { emit(name, payload) { if (name === 'sensor:update') sensorEvent = payload; } });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  async function api(url, body, headers={}, method='POST') {
    const res = await fetch(base+url, body === undefined ? {headers} : {method, headers: {'Content-Type':'application/json', ...headers}, body: JSON.stringify(body)});
    return {status: res.status, json: await res.json()};
  }
  try {
    const payload = {device_id:'WEATHER-001', temperature:29, humidity:70, light_raw:4095, light_mode:'digital', rain_raw:900};
    assert.equal((await api('/devices/heartbeat', {device_id:'WEATHER-001'})).status, 401);
    assert.equal((await api('/sensors/ingest', payload)).status, 401);
    assert.equal((await api('/sensors/ingest', {...payload, device_id:'WEATHER-002'}, {'X-Device-Key':key})).status, 401);
    assert.equal((await api('/sensors/ingest', {...payload, light_raw:123}, {'X-Device-Key':key})).status, 400);
    const heartbeat = await api('/devices/heartbeat', {device_id:'WEATHER-001'}, {'X-Device-Key':key});
    assert.equal(heartbeat.status, 200);
    const id = heartbeat.json.data.device.id;
    const reading = await api('/sensors/ingest', payload, {'X-Device-Key':key});
    assert.equal(reading.status,201);
    assert.equal(reading.json.data.reading.lightCategory,'Terang');
    assert.equal(reading.json.data.reading.rainStatus,'Basah Ringan');
    assert.equal(reading.json.data.reading.isSimulated,false);
    assert.equal(sensorEvent.analysis.comfortMethod,'Fuzzy Mamdani');
    assert.equal(sensorEvent.analysis.fuzzy.ruleCount,54);
    assert.equal((await api('/sensors/ingest', {...payload, light_raw:0}, {'X-Device-Key':key})).status, 201);
    const login = await api('/auth/login', {username:'admin',password:'test-only-password'});
    assert.equal(login.status,200);
    const auth = {Authorization: 'Bearer '+login.json.data.token};
    assert.equal((await api('/locations', {name:'Lab',address:'Pati, Jawa Tengah',deviceId:id}, auth)).status,201);
    const dashboard = await api('/sensors/dashboard');
    assert.equal(dashboard.json.data.latestReading.lightCategory,'Gelap');
    assert.equal(dashboard.json.data.recentReadings.length,2);
    assert.equal(dashboard.json.data.analysis.fuzzy.inputs.lightState,'Gelap');
    assert.equal(dashboard.json.data.analysis.comfortIndex,dashboard.json.data.analysis.fuzzy.score);
    const analysis = await api('/sensors/analysis?deviceId='+id);
    assert.equal(analysis.status,200);
    assert.equal(analysis.json.data.analysis.fuzzy.score,dashboard.json.data.analysis.fuzzy.score);
    const repo = getRepository();
    const newest = await repo.getReadings({ deviceId:id, limit:1, order:'ASC' });
    assert.equal(newest.readings[0].lightRaw,0);
    assert.equal((await api('/sensors/history?deviceId=WEATHER-001')).status, 200);
    assert.equal((await api('/devices/'+id+'/status',{isActive:false},auth,'PATCH')).status,200);
    assert.equal((await api('/sensors/ingest',payload,{'X-Device-Key':key})).status,403);
  } finally {
    await new Promise(resolve => server.close(resolve));
    flushSimulationStoreSync();
    // Test path dipisahkan dari data pengguna.
    fs.rmSync(dir, { recursive:true, force:true });
  }
});
test('PostgreSQL memilih data terbaru sebelum mengurutkan ulang ASC (mock query)', async () => {
  const { getPool, closePool } = await import('../src/config/database.js');
  const { pgRepository } = await import('../src/models/pgRepository.js');
  const pool = getPool();
  const original = pool.query;
  try {
    pool.query = async (sql, params) => {
      assert.match(sql, /ORDER BY sr.recorded_at DESC, sr.id DESC/);
      assert.equal(params.at(-1), 2);
      return {rows:[{id:4, temperature:29, humidity:70, light_raw:0},{id:3,temperature:28,humidity:71,light_raw:4095}]};
    };
    const result = await pgRepository.getReadings({limit:2,order:'ASC',skipStats:true});
    assert.deepEqual(result.readings.map(r=>r.id), [3,4]);
  } finally { pool.query = original; await closePool(); }
});
