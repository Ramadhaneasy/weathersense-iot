import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Clock, Radio, RefreshCw, Wifi } from 'lucide-react';
import { sensorService } from '../services/sensorService';
import { deviceService } from '../services/deviceService';
import { useAuth } from '../context/AuthContext';
import { useSocket, type SensorUpdateEvent } from '../hooks/useSocket';
import {
  DataSourceBadge,
  DeviceStatusBadge,
  ErrorState,
  GlassCard,
  LoadingState,
} from '../components/ui/GlassPrimitives';
import { SensorIconBadge } from '../components/ui/WeatherIcons';
import { SingleSensorChart } from '../components/charts/SensorChart';
import {
  formatDateTimeID,
  formatIntegerID,
  formatNumberID,
  formatRelativeTimeID,
} from '../utils/formatters';
import type { Device, LiveMonitoringResponse } from '../types';

const RANGE_OPTIONS = [
  { hours: 1, label: '1 Jam' },
  { hours: 6, label: '6 Jam' },
  { hours: 12, label: '12 Jam' },
  { hours: 24, label: '24 Jam' },
];

export const LiveMonitoringPage: React.FC = () => {
  const { isAdmin } = useAuth();
  const [devices, setDevices] = useState<Device[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [rangeHours, setRangeHours] = useState<number>(6);
  const [data, setData] = useState<LiveMonitoringResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pulseFlag, setPulseFlag] = useState(false);

  useEffect(() => {
    deviceService
      .listPublic()
      .then((res) => {
        setDevices(res.devices);
        if (res.devices[0]) setSelectedDeviceId((prev) => prev || res.devices[0].id);
      })
      .catch(() => {});
  }, []);

  const fetchLive = useCallback(async () => {
    try {
      setError(null);
      const res = await sensorService.getLiveMonitoring(selectedDeviceId || undefined, rangeHours);
      setData(res);
      if (!selectedDeviceId && res.device) setSelectedDeviceId(res.device.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data live monitoring.');
    } finally {
      setLoading(false);
    }
  }, [selectedDeviceId, rangeHours]);

  useEffect(() => {
    fetchLive();
  }, [fetchLive]);

  const onSensorUpdate = useCallback(
    (payload: SensorUpdateEvent) => {
      setData((prev) => {
        if (!prev?.device) return prev;
        if (payload.reading.deviceId !== prev.device.id) return prev;
        if (payload.reading.isSimulated && prev.latestReading && !prev.latestReading.isSimulated) return prev;

        const cutoff = Date.now() - rangeHours * 3600 * 1000;
        const filtered = [...prev.readings.filter(r => r.isSimulated === payload.reading.isSimulated), payload.reading]
          .filter((r) => new Date(r.recordedAt).getTime() >= cutoff)
          .slice(-260);

        return {
          ...prev,
          device: payload.device || prev.device,
          latestReading: payload.reading,
          readings: filtered,
          isSimulated: payload.reading.isSimulated,
        };
      });
      setPulseFlag(true);
      window.setTimeout(() => setPulseFlag(false), 650);
    },
    [rangeHours]
  );

  const { connected } = useSocket({ onSensorUpdate });

  if (loading) return <LoadingState message="Menghubungkan ke aliran sensor real-time..." />;
  if (error) return <ErrorState message={error} onRetry={fetchLive} />;
  if (!data) return null;

  const latest = data.latestReading;
  const isScenic = !isAdmin;

  return (
    <div className="space-y-3.5">
      {/* Control & Connection Header */}
      <GlassCard className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {data.device && <DeviceStatusBadge status={data.device.status} compact />}
            <DataSourceBadge isSimulated={data.isSimulated} compact />
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                connected
                  ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-700 dark:text-emerald-200'
                  : 'border-rose-400/40 bg-rose-500/20 text-rose-700 dark:text-rose-200'
              }`}
            >
              <Wifi className="h-3.5 w-3.5" />
              {connected ? 'Socket.IO Aktif' : 'Terputus'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {devices.length > 0 && (
              <select
                aria-label="Pilih perangkat live monitoring"
                value={selectedDeviceId}
                onChange={(e) => setSelectedDeviceId(e.target.value)}
                className="glass-select !py-1.5 text-xs font-medium"
              >
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.deviceCode} — {d.locationName}
                  </option>
                ))}
              </select>
            )}

            <div
              className={`flex items-center rounded-full border p-0.5 ${
                isScenic
                  ? 'border-white/25 bg-white/10'
                  : 'border-white/65 bg-white/45 dark:border-white/10 dark:bg-slate-800/55'
              }`}
            >
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.hours}
                  type="button"
                  onClick={() => setRangeHours(opt.hours)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-all ${
                    rangeHours === opt.hours
                      ? isScenic
                        ? 'bg-white text-navy-900 shadow'
                        : 'bg-indigo-600 text-white shadow'
                      : isScenic
                      ? 'text-white/80 hover:bg-white/15'
                      : 'text-navy-800/75 hover:bg-white/60 dark:text-slate-300 dark:hover:bg-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={fetchLive}
              aria-label="Muat ulang data"
              className="glass-btn-secondary !px-2.5 !py-1.5 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/25 pt-2.5 text-xs text-muted-glass">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-sky-400" />
            Pembacaan terakhir:{' '}
            <strong className="text-navy-900 dark:text-white">
              {latest ? formatDateTimeID(latest.recordedAt) : '—'}
            </strong>{' '}
            {latest && `(${formatRelativeTimeID(latest.recordedAt)})`}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Radio
              className={`h-3.5 w-3.5 transition-transform ${
                pulseFlag ? 'scale-125 text-emerald-400' : 'text-sky-300'
              }`}
            />
            {pulseFlag ? 'Data baru diterima!' : `Rentang ${rangeHours} jam • ${data.readings.length} sampel`}
          </span>
        </div>
      </GlassCard>

      {/* Latest Live Metric Cards — Padat dengan Ikon Proper */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <GlassCard className={`p-4 ${pulseFlag ? 'ring-2 ring-orange-300/60' : ''}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <SensorIconBadge kind="temperature" size="sm" />
              <div>
                <p className="text-xs font-semibold text-muted-glass">Suhu Terbaru (DHT11)</p>
                <p className="text-[11px] text-slate-500">
                  Normal: {data.thresholds.tempMinThreshold}°C – {data.thresholds.tempMaxThreshold}°C
                </p>
              </div>
            </div>
            <Activity className="h-4 w-4 text-orange-400" />
          </div>
          <p className="heading-navy mt-3 text-3xl font-light tabular-nums">
            {formatNumberID(latest?.temperature, 1)}{' '}
            <span className="text-base font-semibold text-orange-600">°C</span>
          </p>
        </GlassCard>

        <GlassCard className={`p-4 ${pulseFlag ? 'ring-2 ring-sky-300/60' : ''}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <SensorIconBadge kind="humidity" size="sm" />
              <div>
                <p className="text-xs font-semibold text-muted-glass">Kelembapan Terbaru (DHT11)</p>
                <p className="text-[11px] text-slate-500">
                  Normal: {data.thresholds.humidityMinThreshold}% – {data.thresholds.humidityMaxThreshold}%
                </p>
              </div>
            </div>
            <Activity className="h-4 w-4 text-sky-400" />
          </div>
          <p className="heading-navy mt-3 text-3xl font-light tabular-nums">
            {formatNumberID(latest?.humidity, 1)}{' '}
            <span className="text-base font-semibold text-sky-600">%</span>
          </p>
        </GlassCard>

        <GlassCard className={`p-4 ${pulseFlag ? 'ring-2 ring-violet-300/60' : ''}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <SensorIconBadge kind="light" lightRaw={latest?.lightRaw} size="sm" />
              <div>
                <p className="text-xs font-semibold text-muted-glass">Kondisi Cahaya (LDR)</p>
                <p className="text-[11px] text-slate-500">
                  {latest?.lightCategory || '—'} • Skala 0–4.095
                </p>
              </div>
            </div>
            <Activity className="h-4 w-4 text-violet-400" />
          </div>
          <p className="heading-navy mt-3 text-3xl font-light tabular-nums">
            {latest?.lightMode === 'digital' ? latest.lightCategory : formatIntegerID(latest?.lightRaw)}{' '}
            <span className="text-sm font-semibold text-violet-600">
              {latest?.lightMode === 'digital' ? 'DO' : latest?.lightMode === 'analog' ? 'ADC relatif' : 'kode lama'}
            </span>
          </p>
        </GlassCard>

        <GlassCard className={`p-4 ${pulseFlag ? 'ring-2 ring-cyan-300/60' : ''}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <SensorIconBadge kind="rain" size="sm" />
              <div>
                <p className="text-xs font-semibold text-muted-glass">Deteksi Hujan (MH-RD)</p>
                <p className="text-[11px] text-slate-500">
                  {latest?.rainStatus || 'Kering'} • Batas ≥ {data.thresholds.rainDrizzleThreshold ?? 900}
                </p>
              </div>
            </div>
            <Activity className="h-4 w-4 text-cyan-400" />
          </div>
          <p className="heading-navy mt-3 text-3xl font-light tabular-nums">
            {formatIntegerID(latest?.rainRaw ?? 0)}{' '}
            <span className="text-sm font-semibold text-cyan-600">
              ADC ({formatNumberID(latest?.rainPercent ?? 0, 0)}%)
            </span>
          </p>
        </GlassCard>
      </div>

      {/* Individual Live Charts — 2x2 Proporsional */}
      <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-2">
        <GlassCard className="p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="heading-navy text-sm sm:text-base">Grafik Suhu Udara Real-Time</h2>
              <p className="text-xs text-muted-glass">Sensor DHT11 (°C) • {rangeHours} jam terakhir</p>
            </div>
            <span className="rounded-full border border-orange-300/35 bg-orange-500/20 px-2.5 py-0.5 text-xs font-bold text-orange-600">
              {formatNumberID(latest?.temperature, 1)}°C
            </span>
          </div>
          <SingleSensorChart readings={data.readings} metric="temperature" height={225} />
        </GlassCard>

        <GlassCard className="p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="heading-navy text-sm sm:text-base">Grafik Kelembapan Udara Real-Time</h2>
              <p className="text-xs text-muted-glass">Sensor DHT11 (% RH) • {rangeHours} jam terakhir</p>
            </div>
            <span className="rounded-full border border-sky-300/35 bg-sky-500/20 px-2.5 py-0.5 text-xs font-bold text-sky-600">
              {formatNumberID(latest?.humidity, 1)}%
            </span>
          </div>
          <SingleSensorChart readings={data.readings} metric="humidity" height={225} />
        </GlassCard>

        <GlassCard className="p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="heading-navy text-sm sm:text-base">
                Grafik Kondisi Cahaya (LDR)
              </h2>
              <p className="text-xs text-muted-glass">
                Kode digital 0 = gelap, 4095 = terang; mode analog = ADC relatif • {rangeHours} jam terakhir
              </p>
            </div>
            <span className="rounded-full border border-violet-300/35 bg-violet-500/20 px-3 py-0.5 text-xs font-bold text-violet-700">
              {latest?.lightCategory || '—'} • {latest?.lightCategory || '—'}
            </span>
          </div>
          <SingleSensorChart readings={data.readings} metric="lightRaw" height={225} />
        </GlassCard>

        <GlassCard className="p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="heading-navy text-sm sm:text-base">
                Grafik Deteksi Tetesan Hujan (Raindrop MH-RD)
              </h2>
              <p className="text-xs text-muted-glass">
                Skala kebasahan 0 (kering) – 4.095 (sangat basah) • {rangeHours} jam terakhir
              </p>
            </div>
            <span className="rounded-full border border-cyan-300/35 bg-cyan-500/20 px-3 py-0.5 text-xs font-bold text-cyan-700">
              {formatIntegerID(latest?.rainRaw ?? 0)} ADC • {latest?.rainStatus || 'Kering'}
            </span>
          </div>
          <SingleSensorChart readings={data.readings} metric="rainRaw" height={225} />
        </GlassCard>
      </div>
    </div>
  );
};
