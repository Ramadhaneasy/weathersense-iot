import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider } from './context/AuthContext';
import { WeatherSceneProvider } from './context/WeatherSceneContext';
import { PublicLayout, AdminLayout } from './layouts/AppLayout';
import { AdminRoute } from './components/auth/AdminRoute';
import { DashboardPage } from './pages/DashboardPage';
import { LiveMonitoringPage } from './pages/LiveMonitoringPage';
import { HistoricalDataPage } from './pages/HistoricalDataPage';
import { WeatherPredictionPage } from './pages/WeatherPredictionPage';
import { DeviceDetailPage } from './pages/DeviceDetailPage';
import { SettingsPage } from './pages/SettingsPage';
import { DeviceManagementPage } from './pages/DeviceManagementPage';

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <WeatherSceneProvider>
            <BrowserRouter>
              <Routes>
                {/* Halaman User Publik (1 halaman tunggal tanpa tombol Admin) */}
                <Route element={<PublicLayout />}>
                  <Route path="/" element={<DashboardPage mode="public" />} />
                </Route>

                {/* Portal Khusus Admin — Sidebar Liquid Glass (Dashboard & Manajemen Lokasi) */}
                <Route
                  path="/admin"
                  element={
                    <AdminRoute>
                      <AdminLayout />
                    </AdminRoute>
                  }
                >
                  <Route index element={<DashboardPage mode="admin" />} />
                  <Route path="locations" element={<DeviceManagementPage />} />
                  <Route path="settings" element={<SettingsPage />} />
                  <Route path="live" element={<LiveMonitoringPage />} />
                  <Route path="history" element={<HistoricalDataPage />} />
                  <Route path="analysis" element={<WeatherPredictionPage />} />
                  <Route path="devices/:id" element={<DeviceDetailPage />} />
                  <Route path="*" element={<Navigate to="/admin" replace />} />
                </Route>

                {/* Rute lain diarahkan ke halaman User */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </WeatherSceneProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
};

export default App;
