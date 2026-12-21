import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Plus } from 'lucide-react';
import { sensorService } from '../services/sensorService';
import { useWeatherScene } from '../context/WeatherSceneContext';
import { useSocket, type DeviceUpdateEvent, type SensorUpdateEvent } from '../hooks/useSocket';
import { ErrorState, LoadingState } from '../components/ui/GlassPrimitives';
import { UserWeatherView } from '../components/dashboard/UserWeatherView';
import type { DashboardPayload } from '../types';

export const DashboardPage: React.FC<{ mode?: 'public' | 'admin' }> = ({ mode = 'public' }) => {
  const { syncFromSensor, selectedDeviceId, setSelectedDeviceId, setDevices } = useWeatherScene();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadedDeviceIdRef = useRef<string | null>(null);

  const fetchDashboard = useCallback(
    async (devId?: string) => {
      try {
        setError(null);
        const res = await sensorService.getDashboard(devId || undefined);
        setData(res);
        setDevices(res.devices || []);
        syncFromSensor(res.latestReading, res.analysis);
        loadedDeviceIdRef.current = res.activeDevice?.id || '';
        if (!res.activeDevice) {
          setSelectedDeviceId('');
        } else if (!devId && res.activeDevice.id !== selectedDeviceId) {
          setSelectedDeviceId(res.activeDevice.id);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal memuat ringkasan dashboard.');
      } finally {
        setLoading(false);
      }
    },
    [syncFromSensor, setDevices, setSelectedDeviceId, selectedDeviceId]
  );

  useEffect(() => {
    // Hindari double HTTP fetch saat initial load baru saja menetapkan activeDevice.id
    if (selectedDeviceId && loadedDeviceIdRef.current === selectedDeviceId) {
      return;
    }
    fetchDashboard(selectedDeviceId);
  }, [fetchDashboard, selectedDeviceId]);

  const handleSocketSensorUpdate = useCallback(
    (payload: SensorUpdateEvent) => {
      if (!payload?.reading) return;
      const activeId = loadedDeviceIdRef.current;
      if (activeId && payload.reading.deviceId !== activeId) return;

      syncFromSensor(payload.reading, payload.analysis);
      setData((prev) => {
        if (!prev?.activeDevice) return prev;
        if (payload.reading.deviceId !== prev.activeDevice.id) return prev;
        if (payload.reading.isSimulated && prev.latestReading && !prev.latestReading.isSimulated) return prev;

        const last = prev.recentReadings[prev.recentReadings.length - 1];
        const nextRecent =
          prev.isSimulated !== payload.reading.isSimulated ? [payload.reading] : last && String(last.id) === String(payload.reading.id)
            ? prev.recentReadings
            : [...prev.recentReadings, payload.reading].slice(-45);

        return {
          ...prev,
          activeDevice: payload.device || prev.activeDevice,
          latestReading: payload.reading,
          recentReadings: nextRecent,
          analysis: payload.analysis || prev.analysis,
          alerts: payload.alerts ?? prev.alerts,
          isSimulated: payload.reading.isSimulated,
        };
      });
    },
    [syncFromSensor]
  );

  const handleDeviceUpdated = useCallback(
    (event: DeviceUpdateEvent) => {
      if (event.action === 'heartbeat') {
        if (event.device) {
          setData((prev) => {
            if (!prev?.activeDevice || prev.activeDevice.id !== event.device?.id) return prev;
            return { ...prev, activeDevice: event.device };
          });
        }
        return;
      }
      loadedDeviceIdRef.current = null;
      fetchDashboard(selectedDeviceId);
    },
    [fetchDashboard, selectedDeviceId]
  );

  const { connected } = useSocket({
    onSensorUpdate: handleSocketSensorUpdate,
    onDeviceUpdated: handleDeviceUpdated,
  });

  useEffect(() => {
    const timer = window.setInterval(() => fetchDashboard(selectedDeviceId), 30_000);
    return () => window.clearInterval(timer);
  }, [fetchDashboard, selectedDeviceId]);

  if (loading) return <LoadingState message="Memuat data lingkungan WeatherSense..." />;
  if (error) return <ErrorState message={error} onRetry={() => fetchDashboard(selectedDeviceId)} />;
  if (!data) return null;

  if (mode === 'admin' && !data.activeDevice) {
    return (
      <div className="mx-auto mt-6 max-w-2xl">
        <div className="liquid-glass-card flex flex-col items-center p-8 sm:p-11 text-center text-white">
          <div className="relative z-10 flex flex-col items-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-3xl border border-white/30 bg-white/15 text-sky-200 shadow-lg">
              <MapPin className="h-7 w-7" />
            </div>
            <h1 className="mt-4 text-2xl font-semibold tracking-tight sf-display scenic-text-shadow">
              Belum Ada Lokasi Pemantauan
            </h1>
            <p className="mt-2 max-w-md text-xs sm:text-sm leading-relaxed text-white/80">
              Tambahkan lokasi pemantauan dan pilih perangkat ESP32 pada halaman Manajemen Lokasi agar data cuaca tampil di Beranda Admin maupun halaman User.
            </p>
            <Link
              to="/admin/locations"
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs sm:text-sm font-semibold text-navy-900 shadow-lg transition-all hover:bg-white/90"
            >
              <Plus className="h-4 w-4" />
              Tambah Lokasi &amp; Pilih ESP32
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {mode === 'admin' && data.devices.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="text-xs font-medium text-white/80">
            Menampilkan lokasi pemantauan aktif ({data.devices.length} lokasi)
          </p>
          <select
            aria-label="Pilih lokasi aktif"
            value={selectedDeviceId}
            onChange={(e) => setSelectedDeviceId(e.target.value)}
            className="glass-select !rounded-full !py-1.5 !px-3.5 text-xs font-semibold"
          >
            {data.devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.locationName || d.name} ({d.deviceCode})
              </option>
            ))}
          </select>
        </div>
      )}

      <UserWeatherView
        data={data}
        selectedDeviceId={selectedDeviceId}
        socketConnected={connected}
      />
    </div>
  );
};
