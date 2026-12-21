import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CloudRain, X } from 'lucide-react';

interface WeatherAlertBannerProps {
  alerts: string[];
  isRaining?: boolean;
  locationName?: string;
}

export const WeatherAlertBanner: React.FC<WeatherAlertBannerProps> = ({
  alerts,
  isRaining = false,
  locationName,
}) => {
  const [dismissedKey, setDismissedKey] = useState<string>('');
  const signature = alerts.join('|');

  if (!alerts.length || signature === dismissedKey) {
    return null;
  }

  return (
    <AnimatePresence>
      <motion.div
        key={signature}
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.28 }}
        className={`relative overflow-hidden rounded-2xl border px-4 py-3 text-white shadow-lg backdrop-blur-2xl ${
          isRaining
            ? 'border-cyan-300/45 bg-gradient-to-r from-sky-900/70 via-blue-900/60 to-indigo-900/65'
            : 'border-amber-300/45 bg-gradient-to-r from-amber-900/65 via-orange-900/55 to-rose-900/60'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-white/30 ${
                isRaining ? 'bg-cyan-400/25 text-cyan-200' : 'bg-amber-400/25 text-amber-200'
              }`}
            >
              {isRaining ? <CloudRain className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white">
                  <span
                    className={`h-2 w-2 rounded-full animate-pulse ${
                      isRaining ? 'bg-cyan-300' : 'bg-amber-300'
                    }`}
                  />
                  {isRaining ? 'Peringatan Pelat Sensor Basah' : 'Peringatan Ambang Batas Sensor'}
                </span>
                {locationName && (
                  <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-medium text-white/85">
                    {locationName}
                  </span>
                )}
              </div>
              <ul className="mt-1 space-y-0.5 text-xs text-white/90">
                {alerts.map((msg, idx) => (
                  <li key={idx}>• {msg}</li>
                ))}
              </ul>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDismissedKey(signature)}
            aria-label="Tutup peringatan"
            className="rounded-lg p-1 text-white/70 transition hover:bg-white/15 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
};
