// 27 aturan kenyamanan eksplisit, setiap baris diperluas terang & gelap (54 aturan).
// LDR digital adalah konteks, bukan indikator kenyamanan; konsekuen identik
// untuk terang/gelap supaya malam tidak dianggap otomatis kurang nyaman.
const TABLE = [
  // temperature, humidity,               dry       damp       wet
  ['sejuk',  'rendah',                  'sedang', 'sedang', 'rendah'],
  ['sejuk',  'normal',                  'sedang', 'sedang', 'rendah'],
  ['sejuk',  'tinggi',                  'sedang', 'rendah', 'rendah'],
  ['normal', 'rendah',                  'sedang', 'sedang', 'rendah'],
  ['normal', 'normal',                  'tinggi', 'sedang', 'sedang'],
  ['normal', 'tinggi',                  'sedang', 'sedang', 'rendah'],
  ['panas',  'rendah',                  'sedang', 'rendah', 'rendah'],
  ['panas',  'normal',                  'sedang', 'rendah', 'rendah'],
  ['panas',  'tinggi',                  'rendah', 'rendah', 'rendah'],
];
const WETNESS = ['kering', 'lembap', 'basah'];
export const FUZZY_RULES = TABLE.flatMap(([temperature, humidity, ...outputs]) =>
  WETNESS.flatMap((wetness, i) =>
    ['gelap', 'terang'].map(light => ({
      temperature, humidity, wetness, light, output: outputs[i],
    })),
  ),
).map((rule, i) => ({ id: `R${String(i+1).padStart(2,'0')}`, ...rule }));
