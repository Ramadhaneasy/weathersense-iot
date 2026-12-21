import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Minus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { FuzzyAnalysisPanel } from '../components/analysis/FuzzyAnalysisPanel';
import { useSocket } from '../hooks/useSocket';
import { sensorService } from '../services/sensorService';
import { deviceService } from '../services/deviceService';
import { useWeatherScene } from '../context/WeatherSceneContext';
import { resolveWeatherSceneFromSensor } from '../utils/weatherScene';
import {
  DataSourceBadge,
  ErrorState,
  GlassCard,
  LoadingState,
} from '../components/ui/GlassPrimitives';
import { SensorIconBadge, WeatherConditionIcon } from '../components/ui/WeatherIcons';
import { CombinedSensorChart } from '../components/charts/SensorChart';
import { formatDateTimeID, formatIntegerID, formatNumberID } from '../utils/formatters';
import type { Device, EnvironmentAnalysis, SensorReading } from '../types';

export const WeatherPredictionPage: React.FC = () => {
  const { syncFromSensor } = useWeatherScene();
  const [devices, setDevices] = useState<Device[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [device, setDevice] = useState<Device | null>(null);
  const [latest, setLatest] = useState<SensorReading | null>(null);
  const [analysis, setAnalysis] = useState<EnvironmentAnalysis | null>(null);
  const [trendReadings, setTrendReadings] = useState<SensorReading[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const latestRef = useRef<SensorReading | null>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    deviceService
      .listPublic()
      .then((res) => {
        setDevices(res.devices);
        if (res.devices[0]) setSelectedDeviceId((prev) => prev || res.devices[0].id);
      })
      .catch(() => {});
  }, []);

  const fetchAnalysis = useCallback(async () => {
    const request = ++requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await sensorService.getAnalysis(selectedDeviceId || undefined);
      if (request !== requestRef.current) return;
      const live = latestRef.current;
      if (live && res.latestReading && live.deviceId === res.latestReading.deviceId &&
        new Date(live.recordedAt).getTime() > new Date(res.latestReading.recordedAt).getTime()) return;
      latestRef.current = res.latestReading;
      setDevice(res.device);
      setLatest(res.latestReading);
      setAnalysis(res.analysis);
      setTrendReadings(res.trendReadings);
      syncFromSensor(res.latestReading, res.analysis);
      if (!selectedDeviceId && res.device) setSelectedDeviceId(res.device.id);
    } catch (err) {
      if (request === requestRef.current) setError(err instanceof Error ? err.message : 'Gagal memuat analisis kondisi lingkungan.');
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, [selectedDeviceId, syncFromSensor]);

  useEffect(() => {
    fetchAnalysis();
  }, [fetchAnalysis]);

  const { connected } = useSocket({
    onSensorUpdate: (payload) => {
      if (!payload.reading || !payload.analysis || !selectedDeviceId || payload.reading.deviceId !== selectedDeviceId) return;
      const current = latestRef.current;
      if (current && current.deviceId === selectedDeviceId &&
        ((!current.isSimulated && payload.reading.isSimulated) ||
         new Date(payload.reading.recordedAt) < new Date(current.recordedAt))) return;
      latestRef.current = payload.reading;
      setDevice(payload.device);
      setLatest(payload.reading);
      setAnalysis(payload.analysis);
      setTrendReadings(prev => [...prev.filter(r => r.deviceId === selectedDeviceId &&
        r.isSimulated === payload.reading.isSimulated && String(r.id) !== String(payload.reading.id)), payload.reading].slice(-96));
      syncFromSensor(payload.reading, payload.analysis);
      setError(null);
    },
  });

  const renderTrendIcon = (trend: string) => {
    if (trend === 'naik' || trend === 'meningkat') {
      return <TrendingUp className="h-4 w-4 text-orange-400" />;
    }
    if (trend === 'turun' || trend === 'menurun') {
      return <TrendingDown className="h-4 w-4 text-sky-400" />;
    }
    return <Minus className="h-4 w-4 text-emerald-400" />;
  };

  if (loading) return <LoadingState message="Menghitung indikasi kondisi lingkungan dari 3 sensor..." />;
  if (error) return <ErrorState message={error} onRetry={fetchAnalysis} />;

  const sceneKey = resolveWeatherSceneFromSensor(latest, analysis);

  return (
    <div className="space-y-3.5">
      {/* Header Controls */}
      <GlassCard className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/40 bg-indigo-500/20 px-3 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-200">
              <Sparkles className="h-3.5 w-3.5" />
              Fuzzy Mamdani + Rule-Based
            </span>
            {connected && <span className="text-xs font-medium text-emerald-600 dark:text-emerald-300">● Live</span>}
            {analysis && <DataSourceBadge isSimulated={analysis.isSimulated} compact />}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {devices.length > 0 && (
              <select
                aria-label="Pilih stasiun analisis"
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
            <button type="button" onClick={fetchAnalysis} className="glass-btn-secondary !py-1.5 text-xs">
              <RefreshCw className="h-3.5 w-3.5" />
              Analisis Ulang
            </button>
          </div>
        </div>
      </GlassCard>

      {!analysis || !latest ? (
        <GlassCard className="p-8 text-center text-sm text-muted-glass">
          Belum cukup data pembacaan sensor untuk menghasilkan analisis kondisi lingkungan.
        </GlassCard>
      ) : (
        <>
          {/* Hero Environment Indication + Comfort Gauge */}
          <GlassCard strong className="p-5">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 lg:items-center">
              <div className="lg:col-span-2">
                <div className="flex items-center gap-3.5">
                  <WeatherConditionIcon sceneKey={sceneKey} size="lg" />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                      Indikasi Kondisi Lingkungan • {device?.locationName}
                    </p>
                    <h2 className="heading-navy mt-0.5 text-xl sm:text-2xl">{analysis.condition}</h2>
                  </div>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-navy-800 dark:text-slate-200">
                  {analysis.summary}
                </p>
                <p className="mt-1.5 text-xs text-muted-glass">
                  Dievaluasi: {formatDateTimeID(analysis.evaluatedAt)} • Jendela tren:{' '}
                  {analysis.deltas.windowMinutes} menit terakhir
                </p>
              </div>

              <div className="glass-panel p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-muted-glass">Indeks Kenyamanan Lingkungan</span>
                  <span className="font-bold text-indigo-600">{analysis.comfortIndex.toLocaleString("id-ID")} / 100</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/20">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${analysis.comfortIndex}%`,
                      background: 'linear-gradient(90deg, #34d399, #38bdf8)',
                    }}
                  />
                </div>
                <p className="text-xs text-muted-glass">{analysis.comfortMethod} {analysis.fuzzy ? `• ${analysis.fuzzy.label}` : ""}</p>
                <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                  <div>
                    <p className="text-muted-glass">Titik Embun</p>
                    <p className="font-bold text-navy-900 dark:text-white">{analysis.dewPointApprox}°C</p>
                  </div>
                  <div>
                    <p className="text-muted-glass">Cahaya</p>
                    <p className="font-bold text-navy-900 dark:text-white">{analysis.lightLevelLabel}</p>
                  </div>
                  <div>
                    <p className="text-muted-glass">Status Hujan</p>
                    <p className="font-bold text-cyan-600">{analysis.rainStatus || latest.rainStatus || 'Kering'}</p>
                  </div>
                </div>
              </div>
            </div>
          </GlassCard>

          {/* Disclaimer */}
          <GlassCard className="border-amber-400/40 p-3.5 sm:p-4">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div className="text-xs leading-relaxed">
                <p className="font-bold text-amber-900">Batasan Sistem & Transparansi Pengukuran</p>
                <p className="mt-0.5 text-muted-glass">{analysis.disclaimer}</p>
              </div>
            </div>
          </GlassCard>

          <FuzzyAnalysisPanel analysis={analysis} />

          {/* 4 Delta Cards */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
            <GlassCard className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <SensorIconBadge kind="temperature" size="sm" />
                  <span className="text-xs font-bold text-orange-600">Perubahan Suhu</span>
                </div>
                {renderTrendIcon(analysis.trends.temperature)}
              </div>
              <div className="mt-3 flex items-baseline justify-between">
                <p className="heading-navy text-2xl font-light tabular-nums">
                  {analysis.deltas.temperature >= 0 ? '+' : ''}
                  {formatNumberID(analysis.deltas.temperature, 1)}°C
                </p>
                <span className="text-xs font-semibold capitalize text-muted-glass">
                  Tren {analysis.trends.temperature}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-muted-glass">
                Saat ini: <strong>{formatNumberID(latest.temperature, 1)}°C</strong> (DHT11)
              </p>
            </GlassCard>

            <GlassCard className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <SensorIconBadge kind="humidity" size="sm" />
                  <span className="text-xs font-bold text-sky-600">Perubahan Kelembapan</span>
                </div>
                {renderTrendIcon(analysis.trends.humidity)}
              </div>
              <div className="mt-3 flex items-baseline justify-between">
                <p className="heading-navy text-2xl font-light tabular-nums">
                  {analysis.deltas.humidity >= 0 ? '+' : ''}
                  {formatNumberID(analysis.deltas.humidity, 1)}%
                </p>
                <span className="text-xs font-semibold capitalize text-muted-glass">
                  Tren {analysis.trends.humidity}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-muted-glass">
                Saat ini: <strong>{formatNumberID(latest.humidity, 1)}%</strong> (DHT11)
              </p>
            </GlassCard>

            <GlassCard className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <SensorIconBadge kind="light" lightRaw={latest.lightRaw} size="sm" />
                  <span className="text-xs font-bold text-violet-600">Perubahan Cahaya</span>
                </div>
                {renderTrendIcon(analysis.trends.light)}
              </div>
              <div className="mt-3 flex items-baseline justify-between">
                <p className="heading-navy text-2xl font-light tabular-nums">
                  {latest.lightMode === 'digital' ? (analysis.deltas.lightRaw === 0 ? 'Tetap' : analysis.deltas.lightRaw > 0 ? 'Ke terang' : 'Ke gelap') : `${analysis.deltas.lightRaw >= 0 ? '+' : ''}${formatIntegerID(analysis.deltas.lightRaw)} kode`}
                </p>
                <span className="text-xs font-semibold capitalize text-muted-glass">
                  Tren {analysis.trends.light}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-muted-glass">
                Saat ini: <strong>{latest.lightCategory}</strong>
              </p>
            </GlassCard>

            <GlassCard className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <SensorIconBadge kind="rain" size="sm" />
                  <span className="text-xs font-bold text-cyan-600">Deteksi Hujan</span>
                </div>
                {renderTrendIcon(analysis.trends.rain || 'stabil')}
              </div>
              <div className="mt-3 flex items-baseline justify-between">
                <p className="heading-navy text-2xl font-light tabular-nums">
                  {(analysis.deltas.rainRaw ?? 0) >= 0 ? '+' : ''}
                  {formatIntegerID(analysis.deltas.rainRaw ?? 0)} ADC
                </p>
                <span className="text-xs font-semibold capitalize text-muted-glass">
                  Tren {analysis.trends.rain || 'stabil'}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-muted-glass">
                Saat ini: <strong>{analysis.rainStatus || latest.rainStatus || 'Kering'}</strong> (
                {formatNumberID(analysis.rainPercent ?? latest.rainPercent ?? 0, 0)}%)
              </p>
            </GlassCard>
          </div>

          {/* Explanation & Recommendations */}
          <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
            <GlassCard className="p-4 sm:p-5">
              <h3 className="heading-navy text-sm sm:text-base">Penjelasan Hasil Analisis</h3>
              <p className="mt-0.5 text-xs text-muted-glass">
                Evaluasi pembacaan langsung DHT11, LDR &amp; Raindrop MH-RD dalam {analysis.deltas.windowMinutes} menit terakhir.
              </p>
              <ul className="mt-3 space-y-2">
                {analysis.explanation.map((item, idx) => (
                  <li key={idx} className="glass-panel flex items-start gap-2.5 p-3 text-xs leading-relaxed">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    <span className="text-navy-900 dark:text-slate-200">{item}</span>
                  </li>
                ))}
              </ul>
            </GlassCard>

            <GlassCard className="p-4 sm:p-5">
              <h3 className="heading-navy text-sm sm:text-base">Catatan & Rekomendasi Operasional</h3>
              <p className="mt-0.5 text-xs text-muted-glass">
                Saran otomatis berdasarkan ambang batas sensor pada sistem.
              </p>
              <ul className="mt-3 space-y-2">
                {analysis.recommendations.map((rec, idx) => (
                  <li key={idx} className="glass-panel flex items-start gap-2.5 p-3 text-xs leading-relaxed">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <span className="text-navy-900 dark:text-slate-200">{rec}</span>
                  </li>
                ))}
              </ul>
            </GlassCard>
          </div>

          {/* Trend Chart */}
          <GlassCard className="p-4 sm:p-5">
            <div className="mb-3">
              <h3 className="heading-navy text-sm sm:text-base">Grafik Tren Pembacaan 12 Jam Terakhir</h3>
              <p className="text-xs text-muted-glass">
                Korelasi suhu (°C), kelembapan (%), dan kode pencahayaan relatif (digital 0/100 = status) pada {device?.deviceCode}.
              </p>
            </div>
            <CombinedSensorChart readings={trendReadings} height={250} />
          </GlassCard>
        </>
      )}
    </div>
  );
};
