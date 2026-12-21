import React, { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Shield,
  Settings,
  Activity,
  History,
  ChartNoAxesCombined,
  Sun,
  X,
} from 'lucide-react';
import { ScenicWeatherBackground } from '../components/glass/ScenicWeatherBackground';
import { WeatherSenseLogo } from '../components/ui/WeatherSenseLogo';
import { LocationSearchBar } from '../components/ui/LocationSearchBar';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { useLiveClock } from '../hooks/useLiveClock';
import { formatCompactDateID, formatTimeShort } from '../utils/formatters';

interface AdminNavItem {
  to: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  end?: boolean;
}

const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/locations', label: 'Manajemen Lokasi', icon: MapPin },
  { to: '/admin/live', label: 'Monitoring', icon: Activity },
  { to: '/admin/history', label: 'Riwayat', icon: History },
  { to: '/admin/analysis', label: 'Analisis Lingkungan', icon: ChartNoAxesCombined },
  { to: '/admin/settings', label: 'Pengaturan', icon: Settings },
];

const ADMIN_PAGE_TITLES: Record<string, string> = {
  '/admin': 'Dashboard',
  '/admin/locations': 'Manajemen Lokasi',
  '/admin/live': 'Monitoring',
  '/admin/history': 'Riwayat',
  '/admin/analysis': 'Analisis Lingkungan',
  '/admin/settings': 'Pengaturan',
};

/**
 * Layout Halaman User Publik (/)
 * - Tanpa sidebar dan tanpa tombol Admin (akses Admin khusus melalui /admin)
 * - Latar foto pemandangan cuaca dinamis + navbar Liquid Glass minimalis
 */
export const PublicLayout: React.FC = () => {
  const { theme, toggleTheme } = useTheme();
  const now = useLiveClock();

  return (
    <div className="scenic-shell relative min-h-screen w-full overflow-x-hidden">
      <ScenicWeatherBackground />

      <header className="sticky top-0 z-30 mx-auto w-full max-w-[1440px] px-4 pt-3 sm:px-6 lg:px-10">
        <div className="liquid-glass-nav px-4 py-2.5 sm:px-5">
          <div className="grid grid-cols-2 items-center gap-3 md:grid-cols-[1fr_minmax(260px,420px)_1fr]">
            {/* Kiri: Logo & Nama */}
            <div className="flex items-center justify-start">
              <Link to="/" className="shrink-0">
                <WeatherSenseLogo size="sm" variant="scenic" />
              </Link>
            </div>

            {/* Tengah: Search Bar Pencarian Lokasi */}
            <div className="hidden md:flex items-center justify-center">
              <LocationSearchBar />
            </div>

            {/* Kanan: Tanggal & Jam Minimalis + Tombol Ikon Tema */}
            <div className="flex items-center justify-end gap-3 shrink-0">
              <div className="flex items-center gap-2 text-xs tabular-nums text-white/95 select-none">
                <span className="hidden sm:inline font-medium text-white/75">
                  {formatCompactDateID(now)}
                </span>
                <span className="font-semibold tracking-tight text-sm text-white">
                  {formatTimeShort(now)}
                </span>
              </div>

              <span className="h-4 w-px bg-white/25" aria-hidden="true" />

              <button
                type="button"
                onClick={toggleTheme}
                title={theme === 'light' ? 'Mode Gelap' : 'Mode Terang'}
                aria-label={theme === 'light' ? 'Beralih ke Mode Gelap' : 'Beralih ke Mode Terang'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white transition-all hover:bg-white/25 active:scale-95"
              >
                {theme === 'light' ? (
                  <Moon className="h-4 w-4" />
                ) : (
                  <Sun className="h-4 w-4 text-amber-300" />
                )}
              </button>
            </div>
          </div>

          <div className="mt-2.5 flex justify-center md:hidden">
            <LocationSearchBar />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] px-4 py-4 pb-8 sm:px-6 lg:px-10">
        <Outlet />
      </main>
    </div>
  );
};

/**
 * Layout Portal Khusus Administrator (/admin/*)
 * - Latar pemandangan cuaca + Liquid Glass identik dengan halaman User
 * - Sidebar kiri Liquid Glass berisi 2 halaman: Dashboard & Manajemen Lokasi
 */
export const AdminLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const now = useLiveClock();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const currentTitle = ADMIN_PAGE_TITLES[location.pathname] || 'Dashboard';

  const handleLogout = () => {
    logout();
    setDrawerOpen(false);
    showToast('info', 'Keluar dari Sesi Admin', 'Anda telah keluar dari panel Administrator.');
    navigate('/admin', { replace: true });
  };

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav className="space-y-1.5" aria-label="Navigasi admin">
      {ADMIN_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold transition-all duration-200 ${
                isActive
                  ? 'bg-white text-navy-900 shadow-lg'
                  : 'text-white/85 hover:bg-white/15 hover:text-white'
              }`
            }
          >
            <Icon className="h-[18px] w-[18px] shrink-0" />
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="scenic-shell relative min-h-screen w-full overflow-x-hidden">
      <ScenicWeatherBackground />

      <div className="mx-auto flex min-h-screen w-full max-w-[1480px] gap-4 px-3 py-3 sm:px-5 sm:py-4 lg:px-6">
        {/* Desktop Liquid Glass Sidebar */}
        <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col">
          <div className="liquid-glass-card sticky top-4 flex h-[calc(100vh-2rem)] flex-col justify-between p-5 text-white">
            <div className="relative z-10">
              <Link to="/admin" className="block px-1">
                <WeatherSenseLogo size="sm" variant="scenic" showTagline />
              </Link>

              <div className="mt-7">
                <p className="mb-2.5 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/55">
                  Menu Admin
                </p>
                {renderNavLinks()}
              </div>
            </div>

            {/* Footer Sidebar: Profil Singkat & Keluar */}
            <div className="relative z-10 border-t border-white/15 pt-4 space-y-3">
              {user && (
                <div className="flex items-center gap-2.5 px-1">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/15 text-xs font-bold text-white">
                    {(user.username || 'AD').slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-white">{user.username || 'admin'}</p>
                    <p className="flex items-center gap-1 text-[11px] text-white/65">
                      <Shield className="h-3 w-3 text-sky-200" /> Administrator
                    </p>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/25 bg-white/15 py-2.5 text-xs font-semibold text-white transition-all hover:border-rose-300/45 hover:bg-rose-500/30"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar
              </button>
            </div>
          </div>
        </aside>

        {/* Kolom Konten Utama Admin */}
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          {/* Topbar Liquid Glass Ringkas */}
          <header className="sticky top-3 z-30">
            <div className="liquid-glass-nav flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  aria-label="Buka sidebar admin"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white lg:hidden hover:bg-white/25"
                >
                  <Menu className="h-4 w-4" />
                </button>
                <h1 className="truncate text-base sm:text-lg font-semibold sf-display text-white scenic-text-shadow">
                  {currentTitle}
                </h1>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="flex items-center gap-2 text-xs tabular-nums text-white/95 select-none">
                  <span className="hidden sm:inline font-medium text-white/75">
                    {formatCompactDateID(now)}
                  </span>
                  <span className="font-semibold tracking-tight text-sm text-white">
                    {formatTimeShort(now)}
                  </span>
                </div>

                <span className="h-4 w-px bg-white/25" aria-hidden="true" />

                <button
                  type="button"
                  onClick={toggleTheme}
                  title={theme === 'light' ? 'Mode Gelap' : 'Mode Terang'}
                  aria-label={theme === 'light' ? 'Beralih ke Mode Gelap' : 'Beralih ke Mode Terang'}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white transition-all hover:bg-white/25 active:scale-95"
                >
                  {theme === 'light' ? (
                    <Moon className="h-4 w-4" />
                  ) : (
                    <Sun className="h-4 w-4 text-amber-300" />
                  )}
                </button>
              </div>
            </div>
          </header>

          {/* Konten Halaman */}
          <main className="flex-1 pb-6">
            <Outlet />
          </main>
        </div>
      </div>

      {/* Mobile Drawer Sidebar */}
      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawerOpen(false)}
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="relative z-10 flex h-full w-72 max-w-[82vw] flex-col justify-between border-r border-white/25 bg-slate-950/80 p-5 text-white backdrop-blur-2xl"
            >
              <div>
                <div className="flex items-center justify-between">
                  <WeatherSenseLogo size="sm" variant="scenic" showTagline />
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    aria-label="Tutup menu"
                    className="rounded-full p-1.5 text-white/75 hover:bg-white/15 hover:text-white"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <div className="mt-6">{renderNavLinks(() => setDrawerOpen(false))}</div>
              </div>

              <div className="border-t border-white/15 pt-4 space-y-3">
                {user && (
                  <p className="text-xs text-white/75">
                    Masuk sebagai <strong className="text-white">{user.username || 'admin'}</strong>
                  </p>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/25 bg-white/15 py-2.5 text-xs font-semibold text-white hover:bg-rose-500/35"
                >
                  <LogOut className="h-4 w-4" />
                  Keluar
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
