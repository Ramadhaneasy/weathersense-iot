import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  Cpu,
  Edit3,
  ExternalLink,
  History,
  MapPin,
} from 'lucide-react';
import { deviceService, type UpdateDevicePayload } from '../services/deviceService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  DataSourceBadge,
  DeviceStatusBadge,
  ErrorState,
  GlassCard,
  LoadingState,
} from '../components/ui/GlassPrimitives';
import { SensorIconBadge } from '../components/ui/WeatherIcons';
import { CombinedSensorChart } from '../components/charts/SensorChart';
import { DeviceFormModal } from '../components/devices/DeviceFormModal';
import { StationMapCard } from '../components/ui/StationMapCard';
import {
  formatDateTimeID,
  formatIntegerID,
  formatNumberID,
  formatRelativeTimeID,
} from '../utils/formatters';
import type { DeviceDetailResponse } from '../types';

export const DeviceDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { isAdmin } = useAuth();
  const { showToast } = useToast();

  const [detail, setDetail] = useState<DeviceDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const fetchDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await deviceService.getDetail(id);
      setDetail(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat detail perangkat.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  const handleUpdate = async (deviceId: string, payload: UpdateDevicePayload) => {
    setEditSubmitting(true);
    setEditError(null);
    try {
      await deviceService.update(deviceId, payload);
      setEditOpen(false);
      showToast(
        'success',
        'Detail Perangkat Diperbarui',
        'Informasi lokasi dan perangkat tersimpan tanpa menghapus riwayat sensor.'
      );
      await fetchDetail();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan.');
    } finally {
      setEditSubmitting(false);
    }
  };

  if (loading) return <LoadingState message="Memuat detail perangkat dan lokasi sensor..." />;
  if (error) return <ErrorState message={error} onRetry={fetchDetail} />;
  if (!detail) return null;

  const { device, latestReading, recentReadings, events, stats24h } = detail;
  const hasCoords = device.latitude !== null && device.longitude !== null;

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <Link to="/admin/locations" className="glass-btn-secondary !py-1.5 text-xs">
          <ArrowLeft className="h-3.5 w-3.5" />
          Kembali ke Manajemen Lokasi &amp; ESP32
        </Link>

        {isAdmin && (
          <button
            type="button"
            onClick={() => {
              setEditError(null);
              setEditOpen(true);
            }}
            className="glass-btn-primary !py-1.5 text-xs"
          >
            <Edit3 className="h-3.5 w-3.5" />
            Edit Perangkat & Lokasi
          </button>
        )}
      </div>

      <GlassCard strong className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div className="flex items-start gap-3.5">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-btn-glow"
              style={{ background: 'linear-gradient(135deg, #5c6cf6, #3b9ef6)' }}
            >
              <Cpu className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg border border-indigo-400/40 bg-indigo-500/20 px-2 py-0.5 font-mono text-xs font-bold text-indigo-700">
                  {device.deviceCode}
                </span>
                <DeviceStatusBadge status={device.status} compact />
                <DataSourceBadge isSimulated={detail.isSimulated} compact />
              </div>
              <h2 className="heading-navy mt-1.5 text-lg sm:text-xl">{device.name}</h2>
              <p className="mt-0.5 text-xs text-muted-glass">
                {device.description || 'Unit stasiun cuaca mini berbasis ESP32 DevKit V1.'}
              </p>
            </div>
          </div>

          <div className="glass-panel shrink-0 p-3 text-xs space-y-0.5">
            <p className="flex items-center gap-1.5 text-muted-glass">
              <Clock className="h-3.5 w-3.5 text-sky-400" />
              Komunikasi terakhir:
            </p>
            <p className="font-bold text-navy-900 dark:text-white">
              {formatDateTimeID(device.lastSeenAt)}
            </p>
            <p className="text-[11px] text-muted-glass">({formatRelativeTimeID(device.lastSeenAt)})</p>
          </div>
        </div>
      </GlassCard>

      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        <GlassCard className="p-4 sm:p-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-600">
              <MapPin className="h-4 w-4" />
            </div>
            <div>
              <h3 className="heading-navy text-sm sm:text-base">Informasi Lokasi Pemasangan Sensor</h3>
              <p className="text-xs text-muted-glass">
                Seluruh sensor pada perangkat mengikuti lokasi utama Weather Station ini.
              </p>
            </div>
          </div>

          <dl className="mt-4 space-y-2.5 text-xs sm:text-sm">
            <div className="glass-panel p-3">
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-muted-glass">
                Lokasi Utama
              </dt>
              <dd className="mt-0.5 font-bold text-navy-900 dark:text-white">
                {device.locationName}
              </dd>
            </div>

            <div className="glass-panel p-3">
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-muted-glass">
                Alamat / Area Pemasangan
              </dt>
              <dd className="mt-0.5 text-xs leading-relaxed text-navy-800 dark:text-slate-200">
                {device.address}
              </dd>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="glass-panel p-3">
                <dt className="text-[10px] font-semibold uppercase tracking-wider text-muted-glass">
                  Latitude
                </dt>
                <dd className="mt-0.5 font-mono text-xs font-bold text-navy-900 dark:text-white">
                  {device.latitude !== null ? device.latitude.toFixed(6) : 'Belum diatur'}
                </dd>
              </div>
              <div className="glass-panel p-3">
                <dt className="text-[10px] font-semibold uppercase tracking-wider text-muted-glass">
                  Longitude
                </dt>
                <dd className="mt-0.5 font-mono text-xs font-bold text-navy-900 dark:text-white">
                  {device.longitude !== null ? device.longitude.toFixed(6) : 'Belum diatur'}
                </dd>
              </div>
            </div>

            {hasCoords && (
              <a
                href={`https://www.openstreetmap.org/?mlat=${device.latitude}&mlon=${device.longitude}#map=17/${device.latitude}/${device.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="glass-btn-secondary w-full !py-2 text-xs"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Lihat Titik Koordinat di OpenStreetMap
              </a>
            )}
          </dl>
        </GlassCard>

        <GlassCard className="p-4 sm:p-5 flex flex-col justify-between">
          <div>
            <h3 className="heading-navy text-sm sm:text-base">Kondisi Sensor Terkini & Modul Terpasang</h3>
            <p className="mt-0.5 text-xs text-muted-glass">
              Total riwayat tersimpan: {formatIntegerID(device.readingCount || 0)} data
            </p>

            <div className="mt-3.5 grid grid-cols-2 gap-2.5">
              <div className="glass-panel p-3">
                <div className="flex items-center gap-2">
                  <SensorIconBadge kind="temperature" size="sm" />
                  <span className="text-xs font-semibold text-orange-600">Suhu</span>
                </div>
                <p className="heading-navy mt-2 text-xl tabular-nums">
                  {formatNumberID(latestReading?.temperature, 1)}°C
                </p>
                <p className="mt-0.5 text-[11px] text-muted-glass">
                  24j rata²: {formatNumberID(stats24h.temperature.avg, 1)}°C
                </p>
              </div>

              <div className="glass-panel p-3">
                <div className="flex items-center gap-2">
                  <SensorIconBadge kind="humidity" size="sm" />
                  <span className="text-xs font-semibold text-sky-600">Kelembapan</span>
                </div>
                <p className="heading-navy mt-2 text-xl tabular-nums">
                  {formatNumberID(latestReading?.humidity, 1)}%
                </p>
                <p className="mt-0.5 text-[11px] text-muted-glass">
                  24j rata²: {formatNumberID(stats24h.humidity.avg, 1)}%
                </p>
              </div>

              <div className="glass-panel p-3">
                <div className="flex items-center gap-2">
                  <SensorIconBadge kind="light" lightRaw={latestReading?.lightRaw} size="sm" />
                  <span className="text-xs font-semibold text-violet-600">Cahaya</span>
                </div>
                <p className="heading-navy mt-2 text-xl tabular-nums">
                  {latestReading?.lightMode === 'digital' ? latestReading.lightCategory : formatIntegerID(latestReading?.lightRaw)}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-glass">
                  {latestReading?.lightCategory || '—'}
                </p>
              </div>

              <div className="glass-panel p-3">
                <div className="flex items-center gap-2">
                  <SensorIconBadge kind="rain" size="sm" />
                  <span className="text-xs font-semibold text-cyan-600">Hujan</span>
                </div>
                <p className="heading-navy mt-2 text-xl tabular-nums">
                  {formatIntegerID(latestReading?.rainRaw ?? 0)}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-glass">
                  {latestReading?.rainStatus || 'Kering'} ({formatNumberID(latestReading?.rainPercent ?? 0, 0)}%)
                </p>
              </div>
            </div>

            <div className="mt-3.5">
              <p className="mb-1.5 text-xs font-semibold text-navy-800 dark:text-slate-300">
                Daftar Sensor Fisik Aktif:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {device.sensors.map((sensor) => (
                  <span
                    key={sensor}
                    className="glass-panel px-2.5 py-1 text-xs font-semibold text-navy-900 dark:text-slate-100"
                  >
                    {sensor}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="glass-panel mt-4 p-3 text-xs text-muted-glass">
            Indikasi terakhir:{' '}
            <strong className="text-navy-900 dark:text-white">
              {latestReading?.environmentCondition || 'Belum tersedia'}
            </strong>
          </div>
        </GlassCard>
      </div>

      {hasCoords && <StationMapCard device={device} height={240} />}

      <GlassCard className="p-4 sm:p-5">
        <h3 className="heading-navy mb-0.5 text-sm sm:text-base">Grafik Pembacaan 24 Jam Terakhir</h3>
        <p className="mb-3 text-xs text-muted-glass">
          Tren gabungan suhu, kelembapan, cahaya relatif, dan deteksi hujan pada stasiun {device.deviceCode}.
        </p>
        <CombinedSensorChart readings={recentReadings} height={240} />
      </GlassCard>

      {isAdmin && (
        <GlassCard className="p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-indigo-500" />
            <div>
              <h3 className="heading-navy text-sm sm:text-base">
                Riwayat Kejadian & Perubahan Lokasi Perangkat
              </h3>
              <p className="text-xs text-muted-glass">Audit log dari tabel device_events (khusus Admin).</p>
            </div>
          </div>

          {events.length === 0 ? (
            <p className="mt-3 text-xs text-muted-glass">Belum ada catatan kejadian pada perangkat ini.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="glass-panel flex flex-col gap-1 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <span className="inline-block rounded-lg bg-indigo-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-700 dark:text-indigo-200">
                      {ev.eventType}
                    </span>
                    <p className="mt-1 text-xs text-navy-900 dark:text-slate-100">{ev.message}</p>
                  </div>
                  <div className="text-[11px] text-muted-glass sm:text-right shrink-0">
                    <p>{formatDateTimeID(ev.createdAt)}</p>
                    {ev.createdByName && <p>Oleh: {ev.createdByName}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      )}

      {isAdmin && (
        <DeviceFormModal
          open={editOpen}
          mode="edit"
          initialDevice={device}
          submitting={editSubmitting}
          serverError={editError}
          onClose={() => setEditOpen(false)}
          onSubmitCreate={async () => {}}
          onSubmitEdit={handleUpdate}
        />
      )}
    </div>
  );
};
