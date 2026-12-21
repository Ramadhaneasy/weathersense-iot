import test from 'node:test';
import assert from 'node:assert/strict';
import { membership, INPUT_SETS, OUTPUT_SETS } from '../src/services/fuzzy/membershipFunctions.js';
import { FUZZY_RULES } from '../src/services/fuzzy/fuzzyRules.js';
import { fuzzify } from '../src/services/fuzzy/fuzzification.js';
import { infer } from '../src/services/fuzzy/inference.js';
import { defuzzify } from '../src/services/fuzzy/defuzzification.js';
import { evaluateMamdani } from '../src/services/fuzzy/mamdaniService.js';
import { analyzeEnvironment } from '../src/services/analysisService.js';

const base = {temperature:27,humidity:60,rainRaw:0,lightMode:'digital',lightRaw:4095};
test('fungsi keanggotaan shoulder dan triangle mencakup domain dan titik batas', () => {
  assert.equal(membership(22, INPUT_SETS.temperature.sejuk), 1);
  assert.equal(membership(24.5, INPUT_SETS.temperature.sejuk), 0.5);
  assert.equal(membership(27, INPUT_SETS.temperature.sejuk), 0);
  assert.equal(membership(27, INPUT_SETS.temperature.normal), 1);
  assert.equal(membership(30, INPUT_SETS.temperature.panas), 0.5);
  assert.equal(membership(100, INPUT_SETS.temperature.panas), 1);
  assert.equal(membership(0, OUTPUT_SETS.rendah), 1);
  assert.equal(membership(50, OUTPUT_SETS.sedang), 1);
  assert.equal(membership(100, OUTPUT_SETS.tinggi), 1);
});
test('54 aturan unik dan lengkap untuk 3×3×3×2 kombinasi', () => {
  assert.equal(FUZZY_RULES.length,54);
  const keys = new Set(FUZZY_RULES.map(r=>[r.temperature,r.humidity,r.wetness,r.light].join(':')));
  assert.equal(keys.size,54);
});
test('normal/kering: satu aturan aktif dan centroid hitungan independen', () => {
  const result = evaluateMamdani(base);
  assert.equal(result.activeRules.length,1);
  assert.equal(result.activeRules[0].id,'R26');
  assert.equal(result.activeRules[0].strength,1);
  assert.deepEqual(result.outputStrengths,{rendah:0,sedang:0,tinggi:1});
  assert.equal(result.centroid.numerator,3071);
  assert.equal(result.centroid.denominator,38);
  assert.equal(result.score,80.82);
  assert.equal(result.label,'Nyaman');
});
test('pelat basah dan panas lembap menghasilkan kategori rendah', () => {
  const result = evaluateMamdani({...base,temperature:38,humidity:90,rainRaw:3500});
  assert.equal(result.score,19.18);
  assert.equal(result.label,'Tidak nyaman');
  assert.equal(result.activeRules[0].output,'rendah');
});
test('MIN dan MAX pada input campuran: kekuatan output dan centroid benar', () => {
  const result = evaluateMamdani({...base,temperature:29,humidity:65});
  assert.deepEqual(result.outputStrengths,{rendah:0,sedang:0.3333,tinggi:0.6});
  assert.equal(result.activeRuleCount,2);
  assert.equal(result.score,69.72);
  assert.ok(result.centroid.curve.every(p => p.aggregated === Math.max(p.rendah,p.sedang,p.tinggi)));
});
test('centroid kosong tidak mengembalikan skor rekaan', () => {
  const result = defuzzify({rendah:0,sedang:0,tinggi:0});
  assert.equal(result.centroid,null);
  assert.equal(result.denominator,0);
});
test('LDR gelap/terang one-hot, legacy netral, skor tidak berubah', () => {
  const bright = evaluateMamdani(base);
  const dark = evaluateMamdani({...base,lightRaw:0});
  const unknown = evaluateMamdani({...base,lightMode:'legacy',lightRaw:3200});
  assert.deepEqual(bright.memberships.light,{gelap:0,terang:1});
  assert.deepEqual(dark.memberships.light,{gelap:1,terang:0});
  assert.equal(unknown.inputs.lightState,'Tidak diketahui');
  assert.equal(bright.score,dark.score);
  assert.equal(bright.score,unknown.score);
  assert.equal(evaluateMamdani({...base,lightRaw:300}),null);
});
test('input tidak valid tidak disulap menjadi nol', () => {
  assert.equal(evaluateMamdani({...base,rainRaw:undefined}),null);
  assert.equal(evaluateMamdani({...base,rainRaw:null}),null);
  assert.equal(evaluateMamdani({...base,humidity:101}),null);
  assert.equal(evaluateMamdani({...base,temperature:NaN}),null);
});
test('seluruh sampel domain valid punya aturan aktif, skor terbatas dan kurva valid', () => {
  for(const temperature of [-40,0,22,24.5,27,29,32,33,100]){
    for(const humidity of [0,35,40,50,60,65,75,85,100]){
      for(const rainRaw of [0,500,900,1500,2000,2600,4095]){
        const reading = {...base,temperature,humidity,rainRaw};
        const f = fuzzify(reading);
        const inferred = infer(f.memberships);
        assert.ok(inferred.activeRules.length > 0);
        const { centroid,curve } = defuzzify(inferred.outputStrengths);
        assert.ok(centroid >= 0 && centroid <=100);
        assert.equal(curve.length,101);
      }
    }
  }
});
test('indeks utama adalah Mamdani, indeks sebelumnya tetap tersedia sebagai pembanding', () => {
  const analysis = analyzeEnvironment({...base,recordedAt:new Date().toISOString(),isSimulated:false});
  assert.equal(analysis.comfortMethod,'Fuzzy Mamdani');
  assert.equal(analysis.comfortIndex,analysis.fuzzy.score);
  assert.equal(analysis.ruleBased.score,100);
  const fallback = analyzeEnvironment({...base,rainRaw:undefined,recordedAt:new Date().toISOString()});
  assert.equal(fallback.comfortMethod,'Rule-Based');
  assert.equal(fallback.fuzzy,null);
});
