import { membership, OUTPUT_SETS } from './membershipFunctions.js';

// Centroid diskret pada universe output 0..100, interval 1.
// z* = sum(z * mu_agregat(z)) / sum(mu_agregat(z)).
const GRID = Array.from({ length: 101 }, (_, z) => ({
  z,
  ...Object.fromEntries(Object.entries(OUTPUT_SETS).map(([key, shape]) => [key, membership(z, shape)])),
}));

export function defuzzify(strengths) {
  let numerator = 0, denominator = 0;
  const curve = GRID.map(point => {
    const rendah = Math.min(point.rendah, strengths.rendah);
    const sedang = Math.min(point.sedang, strengths.sedang);
    const tinggi = Math.min(point.tinggi, strengths.tinggi);
    const aggregated = Math.max(rendah, sedang, tinggi);
    numerator += point.z * aggregated;
    denominator += aggregated;
    return { z: point.z, rendah, sedang, tinggi, aggregated };
  });
  return { centroid: denominator > 0 ? numerator/denominator : null, numerator, denominator, curve };
}
