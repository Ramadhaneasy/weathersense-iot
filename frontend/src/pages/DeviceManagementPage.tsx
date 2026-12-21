import { Link } from 'react-router-dom';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Cpu,
  Edit3,
  Link2,
  MapPin,
  Plus,
  Radio,
  Search,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { deviceService } from '../services/deviceService';
import { locationService, type SaveLocationPayload } from '../services/locationService';
import { useSocket } from '../hooks/useSocket';
import { useToast } from '../context/ToastContext';
import {
  ConfirmModal,
  ErrorState,
  GlassCard,
  LoadingState,
} from '../components/ui/GlassPrimitives';
import { LocationFormModal } from '../components/devices/LocationFormModal';
import { formatRelativeTimeID } from '../utils/formatters';
import type { Device, LocationItem } from '../types';

/**
 * Manajemen Lokasi Admin — Live Auto-Discovery Perangkat ESP32
 * Hanya perangkat ESP32 yang benar-benar sedang terhubung yang muncul untuk dipilih.
 */
export const DeviceManagementPage: React.FC = () => {
  const { showToast } = useToast();
  const [locations, setLocations] = useState<LocationItem[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  // Modal Tambah / Ubah Lokasi
  const [locFormOpen, setLocFormOpen] = useState(false);
  const [locFormMode, setLocFormMode] = useState<'create' | 'edit'>('create');
  const [editingLocation, setEditingLocation] = useState<LocationItem | null>(null);
  const [preselectedDeviceId, setPreselectedDeviceId] = useState<string | null>(null);
  const [locSubmitting, setLocSubmitting] = useState(false);
  const [locServerError, setLocServerError] = useState<string | null>(null);

  // Modal Konfirmasi Hapus Lokasi
  const [deletingLocation, setDeletingLocation] = useState<LocationItem | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const fetchAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [locRes, devRes] = await Promise.all([
        locationService.listAdmin(),
        deviceService.listAdmin(),
      ]);
      setLocations(locRes.locations);
      setDevices(devRes.devices);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat manajemen lokasi.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
    // Refresh berkala tiap 10 detik agar status terhubung/terputus (timeout 45s) selalu akurat
    const timer = window.setInterval(() => fetchAll(true), 10_000);
    return () => window.clearInterval(timer);
  }, [fetchAll]);

  // Update real-time begitu ada ESP32 baru menyambung via Socket.IO
  const handleDeviceUpdated = useCallback(() => {
    fetchAll(true);
  }, [fetchAll]);

  useSocket({ onDeviceUpdated: handleDeviceUpdated });

  const openCreateLocation = (deviceIdToPreselect?: string) => {
    setLocFormMode('create');
    setEditingLocation(null);
    setPreselectedDeviceId(deviceIdToPreselect || null);
    setLocServerError(null);
    setLocFormOpen(true);
  };

  const openEditLocation = (loc: LocationItem) => {
    setLocFormMode('edit');
    setEditingLocation(loc);
    setPreselectedDeviceId(null);
    setLocServerError(null);
    setLocFormOpen(true);
  };

  const handleSaveLocation = async (payload: SaveLocationPayload, editId?: string) => {
    setLocSubmitting(true);
    setLocServerError(null);
    try {
      if (locFormMode === 'create') {
        const res = await locationService.create(payload);
        showToast(
          'success',
          'Lokasi Ditambahkan',
          `"${res.location.name}" terhubung ke ${res.location.deviceCode || 'ESP32'}.`
        );
      } else if (editId) {
        const res = await locationService.update(editId, payload);
        showToast('success', 'Lokasi Diperbarui', `"${res.location.name}" berhasil diperbarui.`);
      }
      setLocFormOpen(false);
      await fetchAll(true);
    } catch (err) {
      setLocServerError(err instanceof Error ? err.message : 'Gagal menyimpan lokasi.');
    } finally {
      setLocSubmitting(false);
    }
  };

  const handleDeleteLocation = async () => {
    if (!deletingLocation) return;
    setConfirmLoading(true);
    try {
      await locationService.remove(deletingLocation.id);
      showToast(
        'success',
        'Lokasi Dihapus',
        `"${deletingLocation.name}" dihapus dan riwayat sensor tetap aman.`
      );
      setDeletingLocation(null);
      await fetchAll(true);
    } catch (err) {
      showToast('error', 'Gagal Menghapus', err instanceof Error ? err.message : 'Terjadi kesalahan.');
      setDeletingLocation(null);
    } finally {
      setConfirmLoading(false);
    }
  };

  const q = search.trim().toLowerCase();
  const filteredLocations = locations.filter(
    (l) =>
      !q ||
      l.name.toLowerCase().includes(q) ||
      l.address.toLowerCase().includes(q) ||
      (l.deviceCode || '').toLowerCase().includes(q)
  );

  // Perangkat ESP32 yang benar-benar sedang terhubung saat ini
  const connectedDevices = devices.filter((d) => d.isActive && d.isConnected);
  const unassignedConnected = connectedDevices.filter((d) => !d.locationId);

  if (loading) return <LoadingState message="Memuat manajemen lokasi..." />;
  if (error) return <ErrorState message={error} onRetry={() => fetchAll()} />;

  return (
    <div className="space-y-4">
      {/* Toolbar Ringkas */}
      <GlassCard className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="heading-navy text-base sm:text-lg">Lokasi Pemantauan</h2>
            <p className="text-xs text-muted-glass">
              {locations.length} lokasi aktif • {connectedDevices.length} ESP32 sedang terhubung
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/65" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari lokasi atau ESP32..."
                className="glass-input !rounded-full pl-10 !py-2 text-xs"
              />
            </div>

            <button
              type="button"
              onClick={() => openCreateLocation()}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-navy-900 shadow-lg transition-all hover:bg-white/90"
            >
              <Plus className="h-4 w-4" />
              Tambah Lokasi
            </button>
          </div>
        </div>
      </GlassCard>

      {/* Perangkat ESP32 yang Sedang Terhubung (Live Auto-Discovery) */}
      <GlassCard className="p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-sky-200" />
            <h3 className="heading-navy text-sm sm:text-base">Perangkat ESP32 Terhubung</h3>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
            <Radio className="h-3.5 w-3.5 animate-pulse" />
            Deteksi otomatis ({unassignedConnected.length} siap dipilih)
          </span>
        </div>

        {connectedDevices.length === 0 ? (
          <div className="glass-panel flex flex-col items-center justify-center px-4 py-6 text-center">
            <WifiOff className="h-6 w-6 text-white/50" />
            <p className="mt-2 text-xs sm:text-sm font-semibold text-white">
              Belum ada perangkat ESP32 yang sedang terhubung
            </p>
            <p className="mt-1 max-w-md text-[11px] leading-relaxed text-white/70">
              Nyalakan ESP32 yang sudah di-flash firmware WeatherSense. Begitu tersambung ke server, perangkat langsung muncul di sini untuk dijadikan lokasi pemantauan.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {connectedDevices.map((dev) => (
              <div
                key={dev.id}
                className="glass-panel flex items-center justify-between gap-3 p-3.5 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
                  <div className="min-w-0">
                    <Link to={`/admin/devices/${dev.id}`} className="block truncate font-mono font-bold text-white hover:underline">{dev.deviceCode}</Link>
                    <p className="truncate text-[11px] text-white/70">
                      {dev.locationName
                        ? `Lokasi: ${dev.locationName}`
                        : `Online • ${formatRelativeTimeID(dev.lastSeenAt)}`}
                    </p>
                  </div>
                </div>

                {dev.locationId ? (
                  <span className="shrink-0 rounded-full border border-emerald-300/40 bg-emerald-500/20 px-2.5 py-1 text-[10px] font-semibold text-emerald-200">
                    Terpasang
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => openCreateLocation(dev.id)}
                    className="shrink-0 rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-navy-900 shadow hover:bg-white/90"
                  >
                    Jadikan Lokasi
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </GlassCard>

      {/* Daftar Lokasi yang Sudah Dibuat */}
      {filteredLocations.length === 0 ? (
        <GlassCard className="flex flex-col items-center justify-center p-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/25 bg-white/15 text-sky-200">
            <MapPin className="h-6 w-6" />
          </div>
          <h3 className="heading-navy mt-3.5 text-base sm:text-lg">
            {locations.length === 0 ? 'Belum Ada Lokasi Terdaftar' : 'Lokasi Tidak Ditemukan'}
          </h3>
          <p className="mt-1 max-w-md text-xs text-muted-glass">
            {locations.length === 0
              ? 'Hubungkan perangkat ESP32 terlebih dahulu, lalu klik "Jadikan Lokasi" atau "Tambah Lokasi".'
              : 'Coba kata kunci pencarian lain.'}
          </p>
        </GlassCard>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
          {filteredLocations.map((loc) => (
            <GlassCard key={loc.id} className="flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/15 text-sky-200">
                      <MapPin className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="heading-navy text-base sm:text-lg leading-tight">{loc.name}</h3>
                      <p className="mt-0.5 text-xs text-muted-glass">{loc.address}</p>
                    </div>
                  </div>

                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      loc.deviceConnected
                        ? 'border-emerald-300/40 bg-emerald-500/20 text-emerald-200'
                        : 'border-white/20 bg-white/10 text-white/70'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        loc.deviceConnected ? 'bg-emerald-400' : 'bg-slate-400'
                      }`}
                    />
                    {loc.deviceConnected ? 'Online' : 'Offline'}
                  </span>
                </div>

                <div className="glass-panel mt-4 flex items-center justify-between gap-2 p-3 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <Link2 className="h-4 w-4 shrink-0 text-sky-200" />
                    <span className="truncate font-mono font-bold text-white">
                      {loc.deviceCode || 'Belum ada ESP32'}
                    </span>
                  </div>
                  <span className="shrink-0 text-[11px] text-white/70">
                    {loc.deviceLastSeenAt
                      ? formatRelativeTimeID(loc.deviceLastSeenAt)
                      : 'Belum ada sinyal'}
                  </span>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/15 pt-3.5">
                <button
                  type="button"
                  onClick={() => openEditLocation(loc)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-navy-900 shadow hover:bg-white/90"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Ubah
                </button>
                <button
                  type="button"
                  onClick={() => setDeletingLocation(loc)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-rose-300/35 bg-rose-500/20 px-3.5 py-1.5 text-xs font-semibold text-rose-100 hover:bg-rose-500/35"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus
                </button>
              </div>
            </GlassCard>
          ))}
        </div>
      )}

      {/* Modal Tambah / Ubah Lokasi */}
      <LocationFormModal
        open={locFormOpen}
        mode={locFormMode}
        initialLocation={editingLocation}
        preselectedDeviceId={preselectedDeviceId}
        devices={devices}
        submitting={locSubmitting}
        serverError={locServerError}
        onClose={() => setLocFormOpen(false)}
        onSubmit={handleSaveLocation}
      />

      {/* Konfirmasi Hapus Lokasi */}
      <ConfirmModal
        open={Boolean(deletingLocation)}
        title={`Hapus Lokasi "${deletingLocation?.name}"?`}
        description={`Lokasi "${deletingLocation?.name}" akan dihapus dari halaman User. Riwayat pengukuran sensor tetap tersimpan.`}
        confirmLabel="Hapus Lokasi"
        danger
        loading={confirmLoading}
        onConfirm={handleDeleteLocation}
        onClose={() => setDeletingLocation(null)}
      />
    </div>
  );
};
