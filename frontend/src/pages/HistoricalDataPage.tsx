import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Filter,
  Info,
  Lock,
  RefreshCw,
} from 'lucide-react';
import { sensorService } from '../services/sensorService';
import { deviceService } from '../services/deviceService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  DataSourceBadge,
  ErrorState,
  GlassCard,
  LoadingState,
} from '../components/ui/GlassPrimitives';
import { SensorIconBadge } from '../components/ui/WeatherIcons';
import { CombinedSensorChart, SingleSensorChart } from '../components/charts/SensorChart';
import { formatDateTimeID, formatIntegerID, formatNumberID } from '../utils/formatters';
import type { Device, HistoryResponse } from '../types';

type SensorFilter = 'all' | 'temperature' | 'humidity' | 'lightRaw' | 'rainRaw';

const PAGE_SIZE = 15;

export const HistoricalDataPage: React.FC = () => {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();

  const [devices, setDevices] = useState<Device[]>([]);
  const [deviceId, setDeviceId] = useState<string>('all');
  const [sensorFilter, setSensorFilter] = useState<SensorFilter>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [exporting, setExporting] = useState(false);

  const [data, setData] = useState<HistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loader = isAdmin ? deviceService.listAdmin() : deviceService.listPublic();
    loader
      .then((res) => setDevices(res.devices))
      .catch(() => {});
  }, [isAdmin]);

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const startIso = startDate ? new Date(`${startDate}T00:00:00`).toISOString() : undefined;
      const endIso = endDate ? new Date(`${endDate}T23:59:59`).toISOString() : undefined;

      const res = await sensorService.getHistory({
        deviceId: deviceId === 'all' ? undefined : deviceId,
        startDate: startIso,
        endDate: endIso,
        limit: isAdmin ? 500 : 50,
      });
      setData(res);
      setPage(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat riwayat pengukuran.');
    } finally {
      setLoading(false);
    }
  }, [deviceId, startDate, endDate, isAdmin]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const handleExportCsv = async () => {
    if (!isAdmin) return;
    setExporting(true);
    try {
      const startIso = startDate ? new Date(`${startDate}T00:00:00`).toISOString() : undefined;
      const endIso = endDate ? new Date(`${endDate}T23:59:59`).toISOString() : undefined;
      await sensorService.exportCsv({
        deviceId: deviceId === 'all' ? undefined : deviceId,
        startDate: startIso,
        endDate: endIso,
      });
      showToast('success', 'Ekspor CSV Berhasil', 'File riwayat data sensor sedang diunduh.');
    } catch (err) {
      showToast(
        'error',
        'Ekspor CSV Gagal',
        err instanceof Error ? err.message : 'Gagal mengekspor data.'
      );
    } finally {
      setExporting(false);
    }
  };

  const resetFilters = () => {
    setDeviceId('all');
    setSensorFilter('all');
    setStartDate('');
    setEndDate('');
  };

  const readings = data?.readings || [];
  const totalPages = Math.max(1, Math.ceil(readings.length / PAGE_SIZE));
  const pagedRows = readings.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const chartRows = [...readings].reverse();

  return (
    <div className="space-y-3.5">
      {/* Public Summary Restriction Banner */}
      {!isAdmin && (
        <GlassCard className="p-3.5 sm:p-4">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
              <div className="text-xs">
                <p className="font-bold text-navy-900 dark:text-white">
                  Mode Ringkasan Riwayat Publik (Hanya Baca)
                </p>
                <p className="mt-0.5 text-muted-glass">
                  Menampilkan ringkasan maksimal 50 data dalam 24 jam terakhir. Masuk sebagai Admin untuk arsip lengkap, filter tanggal bebas, dan ekspor CSV.
                </p>
              </div>
            </div>
            <Link to="/admin" className="glass-btn-primary shrink-0 !py-2 !px-3.5 text-xs">
              <Lock className="h-3.5 w-3.5" />
              Masuk Admin
            </Link>
          </div>
        </GlassCard>
      )}

      {/* Filter Bar */}
      <GlassCard className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4 flex-1">
            <div>
              <label className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-navy-800 dark:text-slate-300">
                <Filter className="h-3 w-3 text-sky-400" />
                Perangkat
              </label>
              <select
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value)}
                className="glass-select w-full !py-2 text-xs"
              >
                <option value="all">Semua Perangkat</option>
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.deviceCode} — {d.locationName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-navy-800 dark:text-slate-300">
                Parameter Sensor
              </label>
              <select
                value={sensorFilter}
                onChange={(e) => setSensorFilter(e.target.value as SensorFilter)}
                className="glass-select w-full !py-2 text-xs"
              >
                <option value="all">Semua Parameter</option>
                <option value="temperature">Suhu Udara (°C)</option>
                <option value="humidity">Kelembapan (%)</option>
                <option value="lightRaw">Kode Cahaya (digital 0/4095)</option>
                <option value="rainRaw">Kebasahan Pelat (ADC)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-navy-800 dark:text-slate-300">
                <Calendar className="h-3 w-3 text-sky-400" />
                Tanggal Mulai
              </label>
              <input
                type="date"
                value={startDate}
                disabled={!isAdmin}
                onChange={(e) => setStartDate(e.target.value)}
                className="glass-input !py-2 text-xs disabled:opacity-50"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-navy-800 dark:text-slate-300">
                <Calendar className="h-3 w-3 text-sky-400" />
                Tanggal Akhir
              </label>
              <input
                type="date"
                value={endDate}
                disabled={!isAdmin}
                onChange={(e) => setEndDate(e.target.value)}
                className="glass-input !py-2 text-xs disabled:opacity-50"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={resetFilters} className="glass-btn-secondary !py-2 text-xs">
              Reset
            </button>
            <button type="button" onClick={fetchHistory} className="glass-btn-secondary !py-2 text-xs">
              <RefreshCw className="h-3.5 w-3.5" />
              Segarkan
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={exporting || readings.length === 0}
                className="glass-btn-primary !py-2 text-xs"
              >
                <Download className="h-3.5 w-3.5" />
                {exporting ? 'Menyiapkan...' : 'Ekspor CSV'}
              </button>
            )}
          </div>
        </div>
      </GlassCard>

      {loading ? (
        <LoadingState message="Mengambil data riwayat pengukuran..." />
      ) : error ? (
        <ErrorState message={error} onRetry={fetchHistory} />
      ) : data ? (
        <>
          {/* Statistics Summary Cards (Rata-rata, Min, Maks) */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
            <GlassCard className="p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <SensorIconBadge kind="temperature" size="sm" />
                  <div>
                    <p className="text-xs font-bold text-orange-600">Statistik Suhu (DHT11)</p>
                    <p className="text-[11px] text-muted-glass">{data.stats.count} sampel</p>
                  </div>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="glass-panel p-2">
                  <p className="text-[10px] text-muted-glass">Rata-rata</p>
                  <p className="mt-0.5 text-sm font-bold text-navy-900 dark:text-white">
                    {formatNumberID(data.stats.temperature.avg, 1)}°C
                  </p>
                </div>
                <div className="glass-panel p-2">
                  <p className="text-[10px] text-muted-glass">Minimum</p>
                  <p className="mt-0.5 text-sm font-bold text-sky-600">
                    {formatNumberID(data.stats.temperature.min, 1)}°C
                  </p>
                </div>
                <div className="glass-panel p-2">
                  <p className="text-[10px] text-muted-glass">Maksimum</p>
                  <p className="mt-0.5 text-sm font-bold text-rose-600">
                    {formatNumberID(data.stats.temperature.max, 1)}°C
                  </p>
                </div>
              </div>
            </GlassCard>

            <GlassCard className="p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <SensorIconBadge kind="humidity" size="sm" />
                  <div>
                    <p className="text-xs font-bold text-sky-600">Statistik Kelembapan (DHT11)</p>
                    <p className="text-[11px] text-muted-glass">{data.stats.count} sampel</p>
                  </div>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="glass-panel p-2">
                  <p className="text-[10px] text-muted-glass">Rata-rata</p>
                  <p className="mt-0.5 text-sm font-bold text-navy-900 dark:text-white">
                    {formatNumberID(data.stats.humidity.avg, 1)}%
                  </p>
                </div>
                <div className="glass-panel p-2">
                  <p className="text-[10px] text-muted-glass">Minimum</p>
                  <p className="mt-0.5 text-sm font-bold text-amber-800">
                    {formatNumberID(data.stats.humidity.min, 1)}%
                  </p>
                </div>
                <div className="glass-panel p-2">
                  <p className="text-[10px] text-muted-glass">Maksimum</p>
                  <p className="mt-0.5 text-sm font-bold text-indigo-600">
                    {formatNumberID(data.stats.humidity.max, 1)}%
                  </p>
                </div>
              </div>
            </GlassCard>

            <GlassCard className="p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <SensorIconBadge kind="light" lightRaw={data.stats.lightRaw.avg} size="sm" />
                  <div>
                    <p className="text-xs font-bold text-violet-600">Statistik Kode Cahaya</p>
                    <p className="text-[11px] text-muted-glass">0–4.095 kode digital/analog</p>
                  </div>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="glass-panel p-2">
                  <p className="text-[10px] text-muted-glass">Rata-rata</p>
                  <p className="mt-0.5 text-sm font-bold text-navy-900 dark:text-white">
                    {formatIntegerID(data.stats.lightRaw.avg)}
                  </p>
                </div>
                <div className="glass-panel p-2">
                  <p className="text-[10px] text-muted-glass">Minimum</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-600">
                    {formatIntegerID(data.stats.lightRaw.min)}
                  </p>
                </div>
                <div className="glass-panel p-2">
                  <p className="text-[10px] text-muted-glass">Maksimum</p>
                  <p className="mt-0.5 text-sm font-bold text-violet-600">
                    {formatIntegerID(data.stats.lightRaw.max)}
                  </p>
                </div>
              </div>
            </GlassCard>

            <GlassCard className="p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <SensorIconBadge kind="rain" size="sm" />
                  <div>
                    <p className="text-xs font-bold text-cyan-600">Statistik Hujan (MH-RD)</p>
                    <p className="text-[11px] text-muted-glass">0–4.095 kode digital/analog</p>
                  </div>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="glass-panel p-2">
                  <p className="text-[10px] text-muted-glass">Rata-rata</p>
                  <p className="mt-0.5 text-sm font-bold text-navy-900 dark:text-white">
                    {formatIntegerID(data.stats.rainRaw?.avg ?? 0)}
                  </p>
                </div>
                <div className="glass-panel p-2">
                  <p className="text-[10px] text-muted-glass">Minimum</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-600">
                    {formatIntegerID(data.stats.rainRaw?.min ?? 0)}
                  </p>
                </div>
                <div className="glass-panel p-2">
                  <p className="text-[10px] text-muted-glass">Maksimum</p>
                  <p className="mt-0.5 text-sm font-bold text-cyan-600">
                    {formatIntegerID(data.stats.rainRaw?.max ?? 0)}
                  </p>
                </div>
              </div>
            </GlassCard>
          </div>

          {/* Historical Chart */}
          <GlassCard className="p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="heading-navy text-sm sm:text-base">Grafik Historis Pembacaan Sensor</h2>
                <p className="text-xs text-muted-glass">
                  Menampilkan {readings.length} dari {data.totalAvailable} rekaman yang cocok.
                </p>
              </div>
              <DataSourceBadge isSimulated={data.isSimulated} compact />
            </div>
            {sensorFilter === 'all' ? (
              <CombinedSensorChart readings={chartRows} height={250} />
            ) : (
              <SingleSensorChart readings={chartRows} metric={sensorFilter} height={250} />
            )}
          </GlassCard>

          {/* Historical Table */}
          <GlassCard className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/25 px-4 py-3">
              <div>
                <h2 className="heading-navy text-sm sm:text-base">Tabel Riwayat Pengukuran</h2>
                <p className="text-xs text-muted-glass">
                  Halaman {page} dari {totalPages} • Total tampil: {readings.length} baris
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] text-left text-xs">
                <thead className="bg-white/40 text-[11px] uppercase tracking-wider text-navy-800/75 dark:bg-slate-900/40 dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-2.5 font-bold">Waktu Pencatatan</th>
                    <th className="px-4 py-2.5 font-bold">Perangkat & Lokasi</th>
                    {(sensorFilter === 'all' || sensorFilter === 'temperature') && (
                      <th className="px-4 py-2.5 font-bold">Suhu</th>
                    )}
                    {(sensorFilter === 'all' || sensorFilter === 'humidity') && (
                      <th className="px-4 py-2.5 font-bold">Kelembapan</th>
                    )}
                    {(sensorFilter === 'all' || sensorFilter === 'lightRaw') && (
                      <th className="px-4 py-2.5 font-bold">Cahaya (kode / status)</th>
                    )}
                    {(sensorFilter === 'all' || sensorFilter === 'rainRaw') && (
                      <th className="px-4 py-2.5 font-bold">Hujan (Raindrop)</th>
                    )}
                    <th className="px-4 py-2.5 font-bold">Indikasi Lingkungan</th>
                    <th className="px-4 py-2.5 font-bold">Sumber</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/20">
                  {pagedRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-muted-glass">
                        Tidak ada riwayat pengukuran untuk filter yang dipilih.
                      </td>
                    </tr>
                  ) : (
                    pagedRows.map((row) => (
                      <tr key={row.id} className="transition-colors hover:bg-white/35 dark:hover:bg-white/5">
                        <td className="whitespace-nowrap px-4 py-2.5 font-medium tabular-nums text-navy-900 dark:text-slate-100">
                          {formatDateTimeID(row.recordedAt)}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="font-mono text-xs font-bold text-indigo-700">
                            {row.deviceCode}
                          </span>
                          <p className="text-[11px] text-muted-glass">{row.locationName}</p>
                        </td>
                        {(sensorFilter === 'all' || sensorFilter === 'temperature') && (
                          <td className="whitespace-nowrap px-4 py-2.5 font-semibold text-orange-600">
                            {formatNumberID(row.temperature, 1)}°C
                          </td>
                        )}
                        {(sensorFilter === 'all' || sensorFilter === 'humidity') && (
                          <td className="whitespace-nowrap px-4 py-2.5 font-semibold text-sky-600">
                            {formatNumberID(row.humidity, 1)}%
                          </td>
                        )}
                        {(sensorFilter === 'all' || sensorFilter === 'lightRaw') && (
                          <td className="whitespace-nowrap px-4 py-2.5">
                            <span className="font-semibold text-violet-700">
                              {row.lightMode === 'digital' ? row.lightCategory : `${formatIntegerID(row.lightRaw)} kode`}
                            </span>
                            <span className="ml-1.5 text-[11px] text-muted-glass">
                              ({row.lightMode === 'analog' ? `${row.lightPercent}% • ` : ''}{row.lightCategory})
                            </span>
                          </td>
                        )}
                        {(sensorFilter === 'all' || sensorFilter === 'rainRaw') && (
                          <td className="whitespace-nowrap px-4 py-2.5">
                            <span className="font-semibold text-cyan-600">
                              {row.rainStatus || 'Kering'}
                            </span>
                            <span className="ml-1.5 text-[11px] text-muted-glass">
                              ({formatIntegerID(row.rainRaw ?? 0)} ADC • {formatNumberID(row.rainPercent ?? 0, 0)}%)
                            </span>
                          </td>
                        )}
                        <td className="px-4 py-2.5 font-medium text-navy-900 dark:text-slate-200">
                          {row.environmentCondition}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5">
                          <DataSourceBadge isSimulated={row.isSimulated} compact />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-white/25 px-4 py-3 text-xs">
                <span className="text-muted-glass">
                  Menampilkan {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, readings.length)} dari{' '}
                  {readings.length} baris
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="glass-btn-secondary !px-3 !py-1.5 text-xs disabled:opacity-45"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="glass-btn-secondary !px-3 !py-1.5 text-xs disabled:opacity-45"
                  >
                    Berikutnya
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </GlassCard>
        </>
      ) : null}
    </div>
  );
};
