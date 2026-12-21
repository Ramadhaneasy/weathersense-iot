import { FUZZY_RULES } from './fuzzyRules.js';

// AND = MIN; implikasi = MIN; agregasi firing strength per output = MAX.
// Menggabungkan output yang sama lebih dulu setara dengan MAX atas setiap
// kurva implikasi MIN dan menghindari evaluasi 54 kurva di setiap titik.
export function infer(memberships) {
  const outputStrengths = { rendah: 0, sedang: 0, tinggi: 0 };
  const activeRules = [];
  for (const rule of FUZZY_RULES) {
    const strength = Math.min(
      memberships.temperature[rule.temperature],
      memberships.humidity[rule.humidity],
      memberships.wetness[rule.wetness],
      memberships.light[rule.light],
    );
    if (strength <= 0) continue;
    outputStrengths[rule.output] = Math.max(outputStrengths[rule.output], strength);
    activeRules.push({ ...rule, strength });
  }
  activeRules.sort((a,b) => b.strength-a.strength || a.id.localeCompare(b.id));
  return { outputStrengths, activeRules };
}
