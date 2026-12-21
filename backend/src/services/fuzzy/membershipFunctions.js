// Model eksperimen v1: parameter awal, belum dikalibrasi terhadap respons manusia.
// Bentuk shoulder menjaga coverage di luar rentang nyaman; tidak ada celah aturan.
export const MODEL_VERSION = 'mamdani-v1';
export const INPUT_SETS = {
  temperature: {
    sejuk: ['left', 22, 27],
    normal: ['triangle', 22, 27, 32],
    panas: ['right', 27, 33],
  },
  humidity: {
    rendah: ['left', 35, 55],
    normal: ['triangle', 40, 60, 80],
    tinggi: ['right', 65, 85],
  },
  wetness: {
    kering: ['left', 500, 1500],
    lembap: ['triangle', 500, 1500, 2600],
    basah: ['right', 1500, 2600],
  },
};
export const OUTPUT_SETS = {
  rendah: ['left', 25, 50],
  sedang: ['triangle', 25, 50, 75],
  tinggi: ['right', 50, 75],
};
export const OUTPUT_LABELS = {
  rendah: 'Tidak nyaman',
  sedang: 'Cukup nyaman',
  tinggi: 'Nyaman',
};
const clamp = v => Math.max(0, Math.min(1, v));

export function membership(x, [shape, a, b, c]) {
  if (!Number.isFinite(x)) throw new TypeError('Nilai keanggotaan harus berupa angka terhingga.');
  if (shape === 'left') return clamp((b - x) / (b - a));
  if (shape === 'right') return clamp((x - a) / (b - a));
  if (shape === 'triangle') return clamp(Math.min((x-a)/(b-a), (c-x)/(c-b)));
  throw new Error('Bentuk fungsi keanggotaan tidak dikenal: ' + shape);
}

export function memberships(x, sets) {
  return Object.fromEntries(Object.entries(sets).map(([name, shape]) => [name, membership(x, shape)]));
}
