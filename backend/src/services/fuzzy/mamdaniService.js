import { fuzzify } from './fuzzification.js';
import { infer } from './inference.js';
import { defuzzify } from './defuzzification.js';
import { FUZZY_RULES } from './fuzzyRules.js';
import { MODEL_VERSION, OUTPUT_LABELS } from './membershipFunctions.js';

const round = n => Number(n.toFixed(4));

export function classifyScore(score) {
  if (!Number.isFinite(score)) return null;
  return score < 40 ? 'rendah' : score < 60 ? 'sedang' : 'tinggi';
}

export function evaluateMamdani(reading, thresholds = {}) {
  let fuzzified;
  try {
    fuzzified = fuzzify(reading, thresholds);
  } catch (error) {
    // Historis/firmware lama dengan sensor tidak lengkap: jangan fabrikasi skor.
    if (error instanceof RangeError) return null;
    throw error;
  }
  const { activeRules, outputStrengths } = infer(fuzzified.memberships);
  const result = defuzzify(outputStrengths);
  if (result.centroid === null) return null;
  const score = Number(result.centroid.toFixed(2));
  const category = classifyScore(score);
  return {
    method: 'Fuzzy Mamdani',
    modelVersion: MODEL_VERSION,
    score,
    category,
    label: OUTPUT_LABELS[category],
    inputs: fuzzified.inputs,
    memberships: Object.fromEntries(Object.entries(fuzzified.memberships).map(([key, values]) =>
      [key, Object.fromEntries(Object.entries(values).map(([name, value]) => [name, round(value)]))])),
    ruleCount: FUZZY_RULES.length,
    activeRuleCount: activeRules.length,
    activeRules: activeRules.map(rule => ({ ...rule, strength: round(rule.strength) })),
    outputStrengths: Object.fromEntries(Object.entries(outputStrengths).map(([name,value]) => [name, round(value)])),
    centroid: {
      numerator: round(result.numerator),
      denominator: round(result.denominator),
      step: 1,
      curve: result.curve.map(point => Object.fromEntries(Object.entries(point).map(([key,value]) => [key, round(value)]))),
    },
  };
}
