import type { EnvironmentAnalysis, SensorReading } from '../types';

export type WeatherSceneKey = 'sunny' | 'hot' | 'cloudy' | 'rainy' | 'misty' | 'dusk' | 'night';

export interface WeatherSceneMeta {
  key: WeatherSceneKey;
  label: string;
  shortLabel: string;
  description: string;
  imageUrl: string;
  fallbackGradient: string;
  scrimLight: string;
  scrimDark: string;
  accentGlow: string;
}

export const WEATHER_SCENES: Record<WeatherSceneKey, WeatherSceneMeta> = {
  sunny: {
    key: 'sunny',
    label: 'Cerah',
    shortLabel: 'Cerah',
    description: 'Langit biru terang dan pencahayaan alami tinggi',
    imageUrl: '/backgrounds/sunny.jpg',
    fallbackGradient: 'linear-gradient(180deg, #2b7de9 0%, #63b3ed 52%, #a5d8ff 100%)',
    scrimLight:
      'linear-gradient(180deg, rgba(12, 34, 74, 0.34) 0%, rgba(16, 44, 88, 0.22) 48%, rgba(10, 24, 52, 0.46) 100%)',
    scrimDark:
      'linear-gradient(180deg, rgba(6, 15, 36, 0.56) 0%, rgba(10, 22, 48, 0.48) 50%, rgba(5, 11, 28, 0.68) 100%)',
    accentGlow: 'rgba(125, 211, 252, 0.32)',
  },
  hot: {
    key: 'hot',
    label: 'Cerah Terik',
    shortLabel: 'Terik',
    description: 'Suhu tinggi dengan kondisi LDR terang',
    imageUrl: '/backgrounds/hot.jpg',
    fallbackGradient: 'linear-gradient(180deg, #1d64c8 0%, #5da3f0 48%, #f6c478 100%)',
    scrimLight:
      'linear-gradient(180deg, rgba(22, 36, 68, 0.34) 0%, rgba(44, 34, 24, 0.22) 50%, rgba(28, 22, 18, 0.48) 100%)',
    scrimDark:
      'linear-gradient(180deg, rgba(14, 18, 36, 0.58) 0%, rgba(26, 20, 18, 0.48) 50%, rgba(12, 10, 14, 0.70) 100%)',
    accentGlow: 'rgba(251, 191, 36, 0.28)',
  },
  cloudy: {
    key: 'cloudy',
    label: 'Mendung / Berawan',
    shortLabel: 'Mendung',
    description: 'Cahaya teduh dan kelembapan sedang hingga tinggi',
    imageUrl: '/backgrounds/cloudy.jpg',
    fallbackGradient: 'linear-gradient(180deg, #4b5d78 0%, #7c90ab 52%, #a5b4c7 100%)',
    scrimLight:
      'linear-gradient(180deg, rgba(18, 28, 46, 0.36) 0%, rgba(26, 38, 58, 0.26) 50%, rgba(14, 22, 38, 0.52) 100%)',
    scrimDark:
      'linear-gradient(180deg, rgba(8, 14, 28, 0.58) 0%, rgba(14, 22, 38, 0.50) 50%, rgba(6, 10, 22, 0.72) 100%)',
    accentGlow: 'rgba(148, 163, 184, 0.28)',
  },
  rainy: {
    key: 'rainy',
    label: 'Indikasi Pelat Basah',
    shortLabel: 'Pelat basah',
    description: 'Sensor Raindrop MH-RD mendeteksi kebasahan pelat',
    imageUrl: '/backgrounds/rainy.jpg',
    fallbackGradient: 'linear-gradient(180deg, #1d2d44 0%, #344e6c 52%, #526e8a 100%)',
    scrimLight:
      'linear-gradient(180deg, rgba(10, 22, 42, 0.40) 0%, rgba(16, 32, 56, 0.30) 50%, rgba(8, 18, 36, 0.58) 100%)',
    scrimDark:
      'linear-gradient(180deg, rgba(6, 12, 26, 0.62) 0%, rgba(10, 20, 38, 0.52) 50%, rgba(4, 10, 22, 0.76) 100%)',
    accentGlow: 'rgba(56, 189, 248, 0.26)',
  },
  misty: {
    key: 'misty',
    label: 'Lembap / Berkabut',
    shortLabel: 'Lembap',
    description: 'Kelembapan udara sangat tinggi mendekati titik embun',
    imageUrl: '/backgrounds/misty.jpg',
    fallbackGradient: 'linear-gradient(180deg, #3b5968 0%, #6e8f97 52%, #9eb7b4 100%)',
    scrimLight:
      'linear-gradient(180deg, rgba(12, 32, 38, 0.38) 0%, rgba(18, 42, 48, 0.28) 50%, rgba(10, 24, 28, 0.54) 100%)',
    scrimDark:
      'linear-gradient(180deg, rgba(6, 18, 24, 0.60) 0%, rgba(10, 26, 32, 0.52) 50%, rgba(5, 14, 20, 0.72) 100%)',
    accentGlow: 'rgba(94, 234, 212, 0.22)',
  },
  dusk: {
    key: 'dusk',
    label: 'Senja / Redup',
    shortLabel: 'Senja',
    description: 'Intensitas cahaya LDR meredup menjelang sore atau fajar',
    imageUrl: '/backgrounds/dusk.jpg',
    fallbackGradient: 'linear-gradient(180deg, #273267 0%, #6d5c9a 52%, #e09f7d 100%)',
    scrimLight:
      'linear-gradient(180deg, rgba(18, 22, 54, 0.36) 0%, rgba(36, 28, 66, 0.24) 50%, rgba(16, 18, 42, 0.50) 100%)',
    scrimDark:
      'linear-gradient(180deg, rgba(10, 12, 34, 0.54) 0%, rgba(20, 18, 46, 0.44) 50%, rgba(8, 10, 28, 0.68) 100%)',
    accentGlow: 'rgba(196, 181, 253, 0.28)',
  },
  night: {
    key: 'night',
    label: 'Gelap',
    shortLabel: 'Gelap',
    description: 'Pencahayaan di titik sensor berada di bawah ambang',
    imageUrl: '/backgrounds/night.jpg',
    fallbackGradient: 'linear-gradient(180deg, #060b1e 0%, #101b3f 54%, #1e2d5c 100%)',
    scrimLight:
      'linear-gradient(180deg, rgba(4, 8, 24, 0.34) 0%, rgba(8, 14, 34, 0.26) 50%, rgba(4, 8, 22, 0.52) 100%)',
    scrimDark:
      'linear-gradient(180deg, rgba(3, 6, 18, 0.46) 0%, rgba(6, 11, 28, 0.40) 50%, rgba(3, 6, 18, 0.64) 100%)',
    accentGlow: 'rgba(129, 140, 248, 0.24)',
  },
};

export const WEATHER_SCENE_LIST: WeatherSceneMeta[] = [
  WEATHER_SCENES.sunny,
  WEATHER_SCENES.hot,
  WEATHER_SCENES.cloudy,
  WEATHER_SCENES.rainy,
  WEATHER_SCENES.misty,
  WEATHER_SCENES.dusk,
  WEATHER_SCENES.night,
];

/**
 * Menentukan latar pemandangan cuaca secara otomatis murni dari 3 sensor internal
 * (DHT11 suhu & kelembapan + LDR light_raw + Raindrop MH-RD rain_raw) tanpa Weather API eksternal.
 */
export function resolveWeatherSceneFromSensor(
  reading: SensorReading | null | undefined,
  analysis?: EnvironmentAnalysis | null
): WeatherSceneKey {
  if (!reading) {
    const hour = new Date().getHours();
    if (hour >= 19 || hour < 5) return 'night';
    if (hour === 5 || hour === 18) return 'dusk';
    return 'sunny';
  }

  const temp = Number(reading.temperature);
  const hum = Number(reading.humidity);
  const light = Number(reading.lightRaw);
  const rain = Number(reading.rainRaw ?? 0);
  const condition = (analysis?.condition || reading.environmentCondition || '').toLowerCase();
  const lightCat = (reading.lightCategory || '').toLowerCase();
  const rainStatus = (analysis?.rainStatus || reading.rainStatus || '').toLowerCase();

  // 0. Prioritas utama: Deteksi hujan dari sensor Raindrop MH-RD
  if (analysis ? analysis.isRaining === true : rain >= 900 || rainStatus.includes('basah') || rainStatus.includes('gerimis') || rainStatus.includes('hujan')) {
    return 'rainy';
  }

  if (reading.lightMode === 'digital') {
    if (light === 0) return 'night';
    if (hum >= 85) return 'misty';
    if (temp >= 32.5) return 'hot';
    return 'sunny';
  }

  // 1. Malam / Gelap (LDR rendah)
  if (
    light < 580 ||
    condition.includes('malam') ||
    condition.includes('gelap') ||
    condition.includes('sangat rendah') ||
    lightCat.includes('gelap')
  ) {
    return 'night';
  }

  // 2. Senja / Redup
  if (light < 1100 || lightCat.includes('redup')) {
    return 'dusk';
  }

  // 3. Kelembapan sangat tinggi / Potensi pengembunan
  if (condition.includes('pengembunan') || hum >= 85) {
    return 'misty';
  }

  // 4. Mendung / Berawan / Teduh
  if (
    condition.includes('berawan') ||
    condition.includes('teduh') ||
    condition.includes('lembap') ||
    lightCat.includes('teduh') ||
    (hum >= 77 && light < 2250) ||
    light < 1800
  ) {
    return 'cloudy';
  }

  // 5. Panas & Cahaya Terik
  if (condition.includes('panas') || condition.includes('terik') || temp >= 32.5) {
    return 'hot';
  }

  // 6. Default siang hari terang: Cerah
  return 'sunny';
}
