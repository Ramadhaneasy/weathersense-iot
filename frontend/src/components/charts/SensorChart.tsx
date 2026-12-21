import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTheme } from '../../context/ThemeContext';
import type { SensorReading } from '../../types';
import { formatDateTimeID, formatTimeShort } from '../../utils/formatters';

interface SingleMetricChartProps {
  readings: SensorReading[];
  metric: 'temperature' | 'humidity' | 'lightRaw' | 'rainRaw';
  height?: number;
  scenic?: boolean;
}

const METRIC_CONFIG = {
  temperature: {
    label: 'Suhu Udara',
    unit: '°C',
    color: '#f97316',
    scenicColor: '#fdba74',
    gradientId: 'tempGrad',
  },
  humidity: {
    label: 'Kelembapan Udara',
    unit: '%',
    color: '#0ea5e9',
    scenicColor: '#7dd3fc',
    gradientId: 'humGrad',
  },
  lightRaw: {
    label: 'Kode Cahaya (0–4095)',
    unit: '',
    color: '#8b5cf6',
    scenicColor: '#ddd6fe',
    gradientId: 'lightGrad',
  },
  rainRaw: {
    label: 'Deteksi Hujan (ADC)',
    unit: ' ADC',
    color: '#06b6d4',
    scenicColor: '#67e8f9',
    gradientId: 'rainGrad',
  },
};

export const SingleSensorChart: React.FC<SingleMetricChartProps> = React.memo(({
  readings,
  metric,
  height = 240,
  scenic,
}) => {
  const { theme } = useTheme();
  const isScenic = scenic ?? true;
  const cfg = METRIC_CONFIG[metric];
  const strokeColor = isScenic ? cfg.scenicColor : cfg.color;
  const axisColor = isScenic ? 'rgba(255,255,255,0.76)' : theme === 'dark' ? '#94a3b8' : '#475569';
  const gridColor = isScenic
    ? 'rgba(255, 255, 255, 0.14)'
    : theme === 'dark'
    ? 'rgba(148, 163, 184, 0.14)'
    : 'rgba(99, 102, 241, 0.12)';

  const data = useMemo(
    () =>
      readings.map((r) => ({
        timeLabel: formatTimeShort(r.recordedAt),
        fullTime: formatDateTimeID(r.recordedAt),
        value: Number(r[metric] ?? 0),
        lightCategory: r.lightCategory,
        lightMode: r.lightMode || 'legacy',
        rainStatus: r.rainStatus || 'Kering',
      })),
    [readings, metric]
  );

  if (data.length === 0) {
    return (
      <div
        style={{ height }}
        className={`flex items-center justify-center rounded-2xl border border-dashed text-sm ${
          isScenic
            ? 'border-white/25 text-white/75'
            : 'border-indigo-300/60 text-muted-glass dark:border-white/15'
        }`}
      >
        Belum ada data pengukuran pada rentang ini.
      </div>
    );
  }

  const isAdcMetric = metric === 'lightRaw' || metric === 'rainRaw';

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 10, left: -14, bottom: 0 }}>
          <defs>
            <linearGradient id={`${cfg.gradientId}-${isScenic ? 's' : 'd'}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={strokeColor} stopOpacity={isScenic ? 0.42 : 0.36} />
              <stop offset="95%" stopColor={strokeColor} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="4 4" stroke={gridColor} vertical={false} />
          <XAxis
            dataKey="timeLabel"
            tick={{ fill: axisColor, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            minTickGap={24}
          />
          <YAxis
            tick={{ fill: axisColor, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            domain={isAdcMetric ? [0, 4095] : ['auto', 'auto']}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const row = payload[0].payload as {
                fullTime: string;
                value: number;
                lightCategory: string;
                lightMode: string;
                rainStatus: string;
              };
              return (
                <div
                  className={`rounded-2xl border px-3.5 py-2.5 text-xs shadow-xl backdrop-blur-xl ${
                    isScenic
                      ? 'border-white/30 bg-slate-950/75 text-white'
                      : 'glass-card-strong'
                  }`}
                >
                  <p className={`font-semibold ${isScenic ? 'text-white' : 'text-navy-900 dark:text-white'}`}>
                    {row.fullTime}
                  </p>
                  <p className="mt-1 font-bold" style={{ color: strokeColor }}>
                    {cfg.label}:{' '}
                    {metric === 'lightRaw' && row.lightMode === 'digital' ? row.lightCategory : isAdcMetric ? Math.round(row.value).toLocaleString('id-ID') : row.value}
                    {cfg.unit}
                  </p>
                  {metric === 'lightRaw' && (
                    <p className={`text-[11px] ${isScenic ? 'text-white/75' : 'text-muted-glass'}`}>
                      Kategori: {row.lightCategory}
                    </p>
                  )}
                  {metric === 'rainRaw' && (
                    <p className={`text-[11px] ${isScenic ? 'text-white/75' : 'text-muted-glass'}`}>
                      Status: {row.rainStatus}
                    </p>
                  )}
                </div>
              );
            }}
          />
          <Area
            type={metric === 'lightRaw' ? 'stepAfter' : 'monotone'}
            dataKey="value"
            stroke={strokeColor}
            strokeWidth={2.4}
            fill={`url(#${cfg.gradientId}-${isScenic ? 's' : 'd'})`}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
});

export const CombinedSensorChart: React.FC<{
  readings: SensorReading[];
  height?: number;
  scenic?: boolean;
}> = React.memo(({ readings, height = 270, scenic }) => {
  const { theme } = useTheme();
  const isScenic = scenic ?? true;
  const axisColor = isScenic ? 'rgba(255,255,255,0.76)' : theme === 'dark' ? '#94a3b8' : '#475569';
  const gridColor = isScenic
    ? 'rgba(255, 255, 255, 0.14)'
    : theme === 'dark'
    ? 'rgba(148, 163, 184, 0.14)'
    : 'rgba(99, 102, 241, 0.12)';

  const tempStroke = isScenic ? '#fdba74' : '#f97316';
  const humStroke = isScenic ? '#7dd3fc' : '#0ea5e9';
  const lightStroke = isScenic ? '#ddd6fe' : '#8b5cf6';
  const rainStroke = isScenic ? '#67e8f9' : '#06b6d4';

  const data = useMemo(
    () =>
      readings.map((r) => ({
        timeLabel: formatTimeShort(r.recordedAt),
        fullTime: formatDateTimeID(r.recordedAt),
        temperature: r.temperature,
        humidity: r.humidity,
        lightPercent: r.lightPercent,
        lightMode: r.lightMode || 'legacy',
        lightCategory: r.lightCategory,
        lightRaw: r.lightRaw,
        rainPercent: Number(r.rainPercent ?? 0),
        rainRaw: Number(r.rainRaw ?? 0),
        rainStatus: r.rainStatus || 'Kering',
      })),
    [readings]
  );

  if (data.length === 0) {
    return (
      <div
        style={{ height }}
        className={`flex items-center justify-center rounded-2xl border border-dashed text-sm ${
          isScenic
            ? 'border-white/25 text-white/75'
            : 'border-indigo-300/60 text-muted-glass dark:border-white/15'
        }`}
      >
        Belum ada data sensor untuk ditampilkan.
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="4 4" stroke={gridColor} vertical={false} />
          <XAxis
            dataKey="timeLabel"
            tick={{ fill: axisColor, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            minTickGap={26}
          />
          <YAxis tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const row = payload[0].payload as {
                fullTime: string;
                temperature: number;
                humidity: number;
                lightPercent: number;
                lightMode: string;
                lightCategory: string;
                lightRaw: number;
                rainPercent: number;
                rainRaw: number;
                rainStatus: string;
              };
              return (
                <div
                  className={`rounded-2xl border px-3.5 py-2.5 text-xs space-y-1 shadow-xl backdrop-blur-xl ${
                    isScenic
                      ? 'border-white/30 bg-slate-950/78 text-white'
                      : 'glass-card-strong'
                  }`}
                >
                  <p className={`font-semibold ${isScenic ? 'text-white' : 'text-navy-900 dark:text-white'}`}>
                    {row.fullTime}
                  </p>
                  <p style={{ color: tempStroke }} className="font-semibold">
                    Suhu: {row.temperature.toFixed(1)}°C
                  </p>
                  <p style={{ color: humStroke }} className="font-semibold">
                    Kelembapan: {row.humidity.toFixed(1)}%
                  </p>
                  <p style={{ color: lightStroke }} className="font-semibold">
                    Cahaya: {row.lightMode === 'digital' ? row.lightCategory : row.lightMode === 'analog' ? `${row.lightPercent}% ADC relatif` : `kode lama ${row.lightRaw}`}
                  </p>
                  <p style={{ color: rainStroke }} className="font-semibold">
                    Hujan: {row.rainStatus} ({row.rainPercent}% / {row.rainRaw} ADC)
                  </p>
                </div>
              );
            }}
          />
          <Legend
            wrapperStyle={{
              fontSize: 12,
              color: isScenic ? 'rgba(255,255,255,0.88)' : undefined,
            }}
          />
          <Line
            type="monotone"
            dataKey="temperature"
            name="Suhu (°C)"
            stroke={tempStroke}
            strokeWidth={2.4}
            dot={false}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="humidity"
            name="Kelembapan (%)"
            stroke={humStroke}
            strokeWidth={2.4}
            dot={false}
            isAnimationActive={false}
          />
          <Line
            type="stepAfter"
            dataKey="lightPercent"
            name="Cahaya (digital 0/100 = kode)"
            stroke={lightStroke}
            strokeWidth={2.2}
            dot={false}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="rainPercent"
            name="Kebasahan pelat (%)"
            stroke={rainStroke}
            strokeWidth={2.2}
            strokeDasharray="5 3"
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
});
