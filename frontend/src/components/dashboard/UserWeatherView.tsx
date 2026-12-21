import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  CloudRain,
  Droplets,
  Gauge,
  MapPin,
  Minus,
  Sun,
  TrendingDown,
  TrendingUp,
  Wind,
} from 'lucide-react';
import { useWeatherScene } from '../../context/WeatherSceneContext';
import { useLiveClock } from '../../hooks/useLiveClock';
import { sensorService } from '../../services/sensorService';
import { CombinedSensorChart, SingleSensorChart } from '../charts/SensorChart';
import { SensorIconBadge, WeatherConditionIcon } from '../ui/WeatherIcons';
import { WeatherAlertBanner } from '../ui/WeatherAlertBanner';
import { StationMapCard } from '../ui/StationMapCard';
import {
  formatIntegerID,
  formatNumberID,
  formatTimeShort,
} from '../../utils/formatters';
import type { DashboardPayload, SensorReading } from '../../types';

interface UserWeatherViewProps {
  data: DashboardPayload;
  selectedDeviceId: string;
  socketConnected: boolean;
}

type ChartTab = 'combined' | 'temperature' | 'humidity' | 'lightRaw' | 'rainRaw';
const RANGE_OPTIONS = [1, 6, 12, 24] as const;

/**
 * Halaman Tunggal Monitoring User (Publik) — Minimalis Apple Weather × Liquid Glass
 */
export const UserWeatherView: React.FC<UserWeatherViewProps> = ({
  data,
  selectedDeviceId,
  socketConnected,
}) => {
  const { activeDevice, latestReading, recentReadings, analysis } = data;
  const now = useLiveClock();
  const lightMode = latestReading?.lightMode || 'legacy';
  const stale = Boolean(latestReading && !latestReading.isSimulated && now.getTime() - new Date(latestReading.recordedAt).getTime() > Math.max(10, (data.sendIntervalSeconds || 2) * 3) * 1000);
  const { activeSceneKey } = useWeatherScene();
  const [chartTab, setChartTab] = useState<ChartTab>('combined');
  const [rangeHours, setRangeHours] = useState<number>(6);
  const [rangeReadings, setRangeReadings] = useState<SensorReading[] | null>(null);

  useEffect(() => {
    if (rangeHours === 6) {
      setRangeReadings(null);
      return;
    }
    setRangeReadings(null);
    let cancelled = false;
    sensorService
      .getLiveMonitoring(selectedDeviceId || undefined, rangeHours)
      .then((res) => {
        if (!cancelled) setRangeReadings(res.readings);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [rangeHours, selectedDeviceId]);

  const chartReadings = useMemo(() => {
    if (rangeHours === 6 || !rangeReadings) return recentReadings;
    if (!latestReading) return rangeReadings;
    const last = rangeReadings[rangeReadings.length - 1];
    if (last && String(last.id) === String(latestReading.id)) return rangeReadings.filter(r => r.isSimulated === latestReading.isSimulated);
    return [...rangeReadings.filter(r => r.isSimulated === latestReading.isSimulated), latestReading];
  }, [rangeHours, rangeReadings, recentReadings, latestReading]);

  const summaryPeriod = useMemo(() => {
    const source = chartReadings.length > 0 ? chartReadings.filter(r => r.isSimulated === latestReading?.isSimulated) : latestReading ? [latestReading] : [];
    if (source.length === 0) {
      return { tempMax: null, tempMin: null, humAvg: null };
    }
    const temps = source.map((r) => r.temperature);
    const hums = source.map((r) => r.humidity);
    return {
      tempMax: Math.max(...temps),
      tempMin: Math.min(...temps),
      humAvg: hums.reduce((a, b) => a + b, 0) / hums.length,
    };
  }, [chartReadings, latestReading]);

  const renderDeltaBadge = (trend: string | undefined, text: string) => {
    const Icon =
      trend === 'naik' || trend === 'meningkat'
        ? TrendingUp
        : trend === 'turun' || trend === 'menurun'
        ? TrendingDown
        : Minus;
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium text-white/90">
        <Icon className="h-3 w-3 text-sky-200" />
        {text}
      </span>
    );
  };

  if (!activeDevice) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="mx-auto mt-6 max-w-2xl"
      >
        <div className="liquid-glass-card flex flex-col items-center p-8 sm:p-12 text-center text-white">
          <div className="relative z-10 flex flex-col items-center">
            <WeatherConditionIcon sceneKey={activeSceneKey} size="xl" />
            <h1 className="mt-5 text-2xl sm:text-3xl font-semibold tracking-tight sf-display scenic-text-shadow">
              Belum Ada Lokasi Pemantauan
            </h1>
            <p className="mt-2.5 max-w-md text-xs sm:text-sm leading-relaxed text-white/80">
              Lokasi dan perangkat sensor ESP32 belum diatur oleh Administrator. Data suhu, kelembapan, kondisi cahaya, dan grafik tren akan tampil otomatis di sini setelah lokasi ditambahkan.
            </p>

            <div className="mt-7 grid w-full grid-cols-2 gap-2.5 sm:grid-cols-4 text-left">
              {[
                { label: 'Suhu', value: '— °C' },
                { label: 'Kelembapan', value: '— %' },
                { label: 'Cahaya LDR', value: '—' },
                { label: 'Hujan', value: 'Menunggu' },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl border border-white/20 bg-white/10 p-3 text-center"
                >
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-white/65">
                    {item.label}
                  </p>
                  <p className="mt-1 text-sm font-medium text-white/90">{item.value}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <div className="space-y-3.5">
      {/* ===== BANNER PERINGATAN REAL-TIME (HUJAN / AMBANG BATAS) ===== */}
      {stale && <div role="status" className="rounded-2xl bg-amber-900/80 p-3 text-white text-sm">Data terakhir sudah kedaluwarsa. Periksa koneksi ESP32 dan DHT11; nilai di bawah adalah pembacaan terakhir.</div>}
      {!stale && data.alerts && data.alerts.length > 0 && (
        <WeatherAlertBanner
          alerts={data.alerts}
          isRaining={Boolean(analysis?.isRaining)}
          locationName={activeDevice?.locationName}
        />
      )}

      {/* ===== BARIS 1: HERO LOKASI & SUHU MINIMALIS + 4 KARTU PARAMETER ===== */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
        {/* KIRI: Kartu Hero Minimalis (5 Kolom) */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="liquid-glass-card flex flex-col justify-between p-6 text-white lg:col-span-5"
        >
          {/* Lokasi & Alamat Bersih */}
          <div className="relative z-10">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-white">
                  <MapPin className="h-4 w-4 shrink-0 text-sky-200" />
                  <h1 className="truncate text-xl sm:text-2xl font-semibold tracking-tight sf-display scenic-text-shadow">
                    {activeDevice?.locationName || 'WeatherSense'}
                  </h1>
                </div>
                {activeDevice && (
                  <p className="mt-1 pl-5 text-xs text-white/70 line-clamp-1">
                    {activeDevice.address}
                  </p>
                )}
              </div>

              <span
                title={
                  activeDevice?.status === 'online'
                    ? 'Stasiun aktif menerima data'
                    : 'Stasiun sedang offline'
                }
                className="mt-1.5 inline-flex shrink-0 items-center gap-1.5 text-[11px] font-medium text-white/75"
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    activeDevice?.status === 'online'
                      ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]'
                      : 'bg-slate-300'
                  }`}
                />
                {activeDevice?.status === 'online' ? 'Aktif' : 'Offline'}
              </span>
            </div>

            {/* Suhu Utama SF Pro & Ikon Cuaca */}
            <div className="mt-7 flex items-center justify-between gap-4">
              <div>
                <div className="flex items-start leading-none">
                  <span className="sf-temp-hero text-[80px] sm:text-[92px] text-white">
                    {formatNumberID(latestReading?.temperature, 1)}
                  </span>
                  <span className="mt-1.5 text-3xl sm:text-4xl font-extralight text-white/80">°C</span>
                </div>
                <p className="mt-2.5 text-lg font-medium text-white/95 sf-display">
                  {analysis?.condition || latestReading?.environmentCondition || 'Kondisi Stabil'}
                </p>
              </div>
              <WeatherConditionIcon sceneKey={activeSceneKey} size="xl" />
            </div>
          </div>

          {/* Footer Ultra-Ringkas Tanpa Kapsul Bertumpuk */}
          <div className="relative z-10 mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-3.5 text-xs text-white/80">
            <div className="flex items-center gap-3 font-medium tabular-nums">
              {summaryPeriod.tempMax !== null && summaryPeriod.tempMin !== null && (
                <>
                  <span>
                    T: <strong className="text-white">{formatNumberID(summaryPeriod.tempMax, 1)}°</strong>
                  </span>
                  <span>
                    R: <strong className="text-white">{formatNumberID(summaryPeriod.tempMin, 1)}°</strong>
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 text-[11px] text-white/70">
              {data.isSimulated && (
                <span className="font-medium text-amber-200/90">Data Simulasi</span>
              )}
              {data.isSimulated && <span className="opacity-40">•</span>}
              <span className="tabular-nums">
                Diperbarui {latestReading ? formatTimeShort(latestReading.recordedAt) : '—'}
              </span>
            </div>
          </div>
        </motion.section>

        {/* KANAN: 4 Kartu Liquid Glass Parameter Utama (7 Kolom, 2x2 Padat) */}
        <section
          aria-label="Empat parameter utama WeatherSense"
          className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:col-span-7"
        >
          {/* 1. Suhu Udara */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.04 }}
            className="liquid-glass-card flex flex-col justify-between p-4 sm:p-5 text-white"
          >
            <div className="relative z-10 flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.11em] text-white/75">
                  Suhu Udara
                </p>
                <p className="text-[11px] text-white/60">Sensor DHT11</p>
              </div>
              <SensorIconBadge kind="temperature" />
            </div>

            <div className="relative z-10 mt-3.5">
              <div className="flex items-baseline gap-1.5">
                <span className="text-4xl font-light tracking-tight tabular-nums sf-display">
                  {formatNumberID(latestReading?.temperature, 1)}
                </span>
                <span className="text-lg font-medium text-orange-200">°C</span>
              </div>
              <div className="mt-2">
                {renderDeltaBadge(
                  analysis?.trends.temperature,
                  analysis
                    ? `${analysis.deltas.temperature >= 0 ? '+' : ''}${analysis.deltas.temperature}°C / ${analysis.deltas.windowMinutes} mnt`
                    : 'Stabil'
                )}
              </div>
            </div>

            <div className="relative z-10 mt-4">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-300 via-amber-300 to-rose-400 transition-all duration-700"
                  style={{
                    width: `${Math.min(100, Math.max(8, ((latestReading?.temperature ?? 25) / 45) * 100))}%`,
                  }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-white/70">Rentang nyaman: 22°C – 28°C</p>
            </div>
          </motion.div>

          {/* 2. Kelembapan Udara */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.08 }}
            className="liquid-glass-card flex flex-col justify-between p-4 sm:p-5 text-white"
          >
            <div className="relative z-10 flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.11em] text-white/75">
                  Kelembapan Udara
                </p>
                <p className="text-[11px] text-white/60">Sensor DHT11</p>
              </div>
              <SensorIconBadge kind="humidity" />
            </div>

            <div className="relative z-10 mt-3.5">
              <div className="flex items-baseline gap-1.5">
                <span className="text-4xl font-light tracking-tight tabular-nums sf-display">
                  {formatNumberID(latestReading?.humidity, 1)}
                </span>
                <span className="text-lg font-medium text-sky-200">%</span>
              </div>
              <div className="mt-2">
                {renderDeltaBadge(
                  analysis?.trends.humidity,
                  analysis ? `Titik embun ~${analysis.dewPointApprox}°C` : 'Menghitung...'
                )}
              </div>
            </div>

            <div className="relative z-10 mt-4">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-300 via-sky-400 to-indigo-400 transition-all duration-700"
                  style={{ width: `${Math.min(100, Math.max(5, latestReading?.humidity ?? 0))}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-white/70">
                Tren {analysis?.trends.humidity || 'stabil'} • Rentang normal 40% – 85%
              </p>
            </div>
          </motion.div>

          {/* 3. Intensitas Cahaya */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.12 }}
            className="liquid-glass-card flex flex-col justify-between p-4 sm:p-5 text-white"
          >
            <div className="relative z-10 flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.11em] text-white/75">
                  Kondisi Cahaya
                </p>
                <p className="text-[11px] text-white/60">Sensor LDR ({lightMode === 'digital' ? 'Digital' : lightMode === 'analog' ? 'Analog' : 'Mode belum diketahui'})</p>
              </div>
              <SensorIconBadge kind="light" lightRaw={latestReading?.lightRaw} />
            </div>

            <div className="relative z-10 mt-3.5">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-3xl sm:text-4xl font-light tracking-tight tabular-nums sf-display">
                  {!latestReading ? '—' : lightMode === 'digital' ? latestReading.lightCategory : formatIntegerID(latestReading.lightRaw)}
                </span>
                <span className="text-xs font-semibold text-amber-200">
                  {lightMode === 'digital' ? 'DO' : lightMode === 'analog' ? 'ADC relatif' : 'Kode lama'}
                </span>
              </div>
              <div className="mt-2">
                {renderDeltaBadge(
                  analysis?.trends.light,
                  latestReading?.lightCategory || 'Menunggu data'
                )}
              </div>
            </div>

            <div className="relative z-10 mt-4">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-400 via-violet-300 to-amber-300 transition-all duration-700"
                  style={{ width: `${Math.min(100, Math.max(0, latestReading?.lightPercent ?? 0))}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-white/70">
                {lightMode === 'digital' ? 'Status terang/gelap, bukan intensitas atau lux' : lightMode === 'analog' ? 'Skala ADC relatif, bukan lux' : 'Data lama tanpa informasi mode; bukan intensitas terverifikasi'}
              </p>
            </div>
          </motion.div>

          {/* 4. Deteksi Hujan (Raindrop MH-RD) */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.16 }}
            className="liquid-glass-card flex flex-col justify-between p-4 sm:p-5 text-white"
          >
            <div className="relative z-10 flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.11em] text-white/75">
                  Deteksi Hujan
                </p>
                <p className="text-[11px] text-white/60">Sensor Raindrop MH-RD</p>
              </div>
              <SensorIconBadge kind="rain" />
            </div>

            <div className="relative z-10 mt-3.5">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-semibold tracking-tight sf-display text-white">
                  {analysis?.rainStatus || latestReading?.rainStatus || '—'}
                </span>
                <span className="text-xs font-semibold text-cyan-200 tabular-nums">
                  {formatNumberID(latestReading?.rainPercent ?? 0, 0)}%
                </span>
              </div>
              <div className="mt-2">
                {renderDeltaBadge(
                  analysis?.trends.rain,
                  `${formatIntegerID(latestReading?.rainRaw ?? 0)} ADC`
                )}
              </div>
            </div>

            <div className="relative z-10 mt-4">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-300 via-cyan-300 to-blue-400 transition-all duration-700"
                  style={{ width: `${Math.min(100, Math.max(4, latestReading?.rainPercent ?? 0))}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-white/70">
                Kebasahan pelat relatif; bukan curah hujan atau bukti hujan masih berlangsung
              </p>
            </div>
          </motion.div>
        </section>
      </div>

      {/* ===== BARIS 2: GRAFIK TREN (1J/6J/12J/24J) + RINGKASAN KONDISI ===== */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.18 }}
          className="liquid-glass-card p-4 sm:p-5 text-white lg:col-span-8"
        >
          <div className="relative z-10 flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h2 className="text-base font-semibold sf-display text-white">
                Grafik Tren Cuaca ({rangeHours} Jam Terakhir)
              </h2>
              <p className="text-xs text-white/70">
                {socketConnected
                  ? `Pembaruan otomatis real-time • ${chartReadings.length} pembacaan`
                  : `Menampilkan ${chartReadings.length} pembacaan terbaru`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-0.5 rounded-full border border-white/20 bg-white/10 p-0.5">
                {RANGE_OPTIONS.map((hrs) => (
                  <button
                    key={hrs}
                    type="button"
                    onClick={() => setRangeHours(hrs)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all ${
                      rangeHours === hrs
                        ? 'bg-white text-navy-900 shadow'
                        : 'text-white/80 hover:bg-white/15'
                    }`}
                  >
                    {hrs}J
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-0.5 rounded-full border border-white/20 bg-white/10 p-0.5">
                {(
                  [
                    { id: 'combined', label: 'Gabungan' },
                    { id: 'temperature', label: 'Suhu' },
                    { id: 'humidity', label: 'Kelembapan' },
                    { id: 'lightRaw', label: 'Cahaya' },
                    { id: 'rainRaw', label: 'Hujan' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setChartTab(tab.id)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all ${
                      chartTab === tab.id
                        ? 'bg-white text-navy-900 shadow'
                        : 'text-white/80 hover:bg-white/15'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="relative z-10 mt-3.5">
            {chartTab === 'combined' ? (
              <CombinedSensorChart readings={chartReadings} height={220} scenic />
            ) : (
              <SingleSensorChart readings={chartReadings} metric={chartTab} height={220} scenic />
            )}
          </div>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.22 }}
          className="liquid-glass-card flex flex-col justify-between p-4 sm:p-5 text-white lg:col-span-4"
        >
          <div className="relative z-10 space-y-3">
            <div className="flex items-center gap-2.5">
              <SensorIconBadge kind="comfort" size="sm" />
              <div>
                <h2 className="text-sm font-semibold sf-display">Ringkasan Kondisi</h2>
                <p className="text-[11px] text-white/70">Ikhtisar {rangeHours} jam terakhir</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-2xl border border-white/20 bg-white/10 p-2.5">
                <p className="flex items-center gap-1 text-[10px] font-medium text-white/70">
                  <Wind className="h-3 w-3 text-sky-200" /> Titik Embun
                </p>
                <p className="mt-1 text-base font-semibold tabular-nums">
                  {analysis ? `${analysis.dewPointApprox}°C` : '—'}
                </p>
              </div>
              <div className="rounded-2xl border border-white/20 bg-white/10 p-2.5">
                <p className="flex items-center gap-1 text-[10px] font-medium text-white/70">
                  <Droplets className="h-3 w-3 text-sky-200" /> Rata² Kelembapan
                </p>
                <p className="mt-1 text-base font-semibold tabular-nums">
                  {summaryPeriod.humAvg !== null ? `${formatNumberID(summaryPeriod.humAvg, 0)}%` : '—'}
                </p>
              </div>
              <div className="rounded-2xl border border-white/20 bg-white/10 p-2.5">
                <p className="flex items-center gap-1 text-[10px] font-medium text-white/70">
                  <Sun className="h-3 w-3 text-amber-200" /> Pencahayaan
                </p>
                <p className="mt-1 text-xs font-semibold leading-snug">
                  {latestReading?.lightCategory || '—'}
                </p>
              </div>
              <div className="rounded-2xl border border-white/20 bg-white/10 p-2.5">
                <p className="flex items-center gap-1 text-[10px] font-medium text-white/70">
                  <CloudRain className="h-3 w-3 text-cyan-200" /> Status Hujan
                </p>
                <p className="mt-1 text-xs font-semibold leading-snug text-cyan-100">
                  {analysis?.rainStatus || latestReading?.rainStatus || '—'} ({formatNumberID(latestReading?.rainPercent ?? 0, 0)}%)
                </p>
              </div>
              <div className="col-span-2 rounded-2xl border border-white/20 bg-white/10 p-2.5 flex items-center justify-between">
                <span className="flex items-center gap-1 text-[10px] font-medium text-white/75">
                  <Gauge className="h-3 w-3 text-emerald-200" /> Indeks Lingkungan ({analysis?.comfortMethod || "—"})
                </span>
                <span className="text-sm font-semibold tabular-nums text-emerald-200">
                  {analysis ? `${analysis.comfortIndex.toLocaleString("id-ID")}/100` : '—'}
                </span>
              </div>
            </div>

            {analysis?.recommendations?.[0] && (
              <div className="rounded-2xl border border-white/20 bg-white/10 p-3 text-xs leading-relaxed text-white/85">
                {analysis.recommendations[0]}
              </div>
            )}
          </div>

          <p className="relative z-10 mt-3 border-t border-white/20 pt-2.5 text-[11px] leading-relaxed text-white/70">
            Indikasi lokal berbasis sensor, bukan prakiraan cuaca resmi. Indeks kenyamanan merupakan model eksperimental.
          </p>
        </motion.section>
      </div>

      {/* ===== BARIS 3: PETA LOKASI STASIUN (JIKA KOORDINAT TERSEDIA) ===== */}
      <StationMapCard device={activeDevice} height={220} />
    </div>
  );
};
