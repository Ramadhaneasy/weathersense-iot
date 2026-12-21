import { INPUT_SETS, memberships } from './membershipFunctions.js';

function inputNumber(v, field, min, max) {
  // Jangan mengubah null/"" menjadi nol: 0 adalah pembacaan sensor yang sah.
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) {
    throw new RangeError(`${field} tidak valid untuk model Mamdani`);
  }
  return v;
}

export function fuzzify(reading, thresholds = {}) {
  const temperature = inputNumber(reading.temperature, 'temperature', -40, 100);
  const humidity = inputNumber(reading.humidity, 'humidity', 0, 100);
  const wetness = inputNumber(reading.rainRaw, 'rainRaw', 0, 4095);
  const mode = reading.lightMode || 'legacy';
  let light = { gelap: 1, terang: 1 };
  let lightState = 'Tidak diketahui';
  if (mode === 'digital') {
    if (reading.lightRaw !== 0 && reading.lightRaw !== 4095) throw new RangeError('Kode LDR digital harus 0 atau 4095');
    lightState = reading.lightRaw === 0 ? 'Gelap' : 'Terang';
    light = { gelap: reading.lightRaw === 0 ? 1 : 0, terang: reading.lightRaw === 4095 ? 1 : 0 };
  } else if (mode === 'analog') {
    const lightRaw = inputNumber(reading.lightRaw, 'lightRaw', 0, 4095);
    // Ambang analog hanya menentukan konteks; tidak memengaruhi skor kenyamanan.
    const split = (Number(thresholds.lightDarkThreshold ?? 900) + Number(thresholds.lightBrightThreshold ?? 2800)) / 2;
    const bright = lightRaw >= split;
    lightState = bright ? 'Terang' : 'Gelap';
    light = { gelap: bright ? 0 : 1, terang: bright ? 1 : 0 };
  }
  return {
    inputs: { temperature, humidity, wetness, lightMode: mode, lightState },
    memberships: {
      temperature: memberships(temperature, INPUT_SETS.temperature),
      humidity: memberships(humidity, INPUT_SETS.humidity),
      wetness: memberships(wetness, INPUT_SETS.wetness),
      light,
    },
  };
}
