// Deterministic impact maths. The model never computes these numbers; it only explains them.
// Factors are rounded, illustrative planning values in kg CO2e per passenger-km.
// Real values vary with vehicle, occupancy and the local power grid.

export const MODES = {
  car: { label: "Car", kgPerKm: 0.17 },
  two_wheeler: { label: "Two-wheeler", kgPerKm: 0.07 },
  auto_rickshaw: { label: "Auto-rickshaw", kgPerKm: 0.1 },
  bus: { label: "Bus", kgPerKm: 0.08 },
  metro: { label: "Metro or train", kgPerKm: 0.04 },
  cycle: { label: "Cycle", kgPerKm: 0 },
  walk: { label: "Walk", kgPerKm: 0 },
};

export const FACTOR_NOTE =
  "Rounded illustrative factors (kg CO2e per passenger-km). Real values vary by vehicle, load and grid.";

const WEEKS_PER_YEAR = 50;

export function annualKg(mode, oneWayKm, daysPerWeek) {
  const m = MODES[mode];
  if (!m) throw new RangeError(`unknown mode: ${mode}`);
  return round(m.kgPerKm * oneWayKm * 2 * daysPerWeek * WEEKS_PER_YEAR);
}

/**
 * Compare the user's current commute with cleaner alternatives.
 * Returns only alternatives that actually emit less, sorted by saving.
 */
export function commuteAlternatives({ mode, oneWayKm, daysPerWeek }) {
  if (!MODES[mode] || oneWayKm <= 0 || daysPerWeek <= 0) return { currentKgPerYear: 0, alternatives: [] };
  const current = annualKg(mode, oneWayKm, daysPerWeek);
  const alternatives = Object.keys(MODES)
    .filter((k) => k !== mode && MODES[k].kgPerKm < MODES[mode].kgPerKm)
    .filter((k) => !(["walk", "cycle"].includes(k) && oneWayKm > (k === "walk" ? 3 : 10)))
    .map((k) => {
      const alt = annualKg(k, oneWayKm, daysPerWeek);
      return {
        mode: k,
        label: MODES[k].label,
        kgPerYear: alt,
        savedKgPerYear: round(current - alt),
        savedPercent: current > 0 ? Math.round(((current - alt) / current) * 100) : 0,
      };
    })
    .sort((a, b) => b.savedKgPerYear - a.savedKgPerYear)
    .slice(0, 3);
  return { currentKgPerYear: current, alternatives };
}

const round = (n) => Math.round(n * 10) / 10;

/** Illustrative uncertainty band applied to every CO2e figure: factors vary with vehicle, load and grid. */
export const RANGE = { low: 0.7, high: 1.3 };
export const withRange = (kg) => ({ kg: round(kg), low: round(kg * RANGE.low), high: round(kg * RANGE.high) });

/** Annual kg CO2e per person for every mode on the user's own distance and days, for client-side what-if. */
export function modeTable({ oneWayKm, daysPerWeek }) {
  return Object.entries(MODES).map(([mode, m]) => ({ mode, label: m.label, ...withRange(annualKg(mode, oneWayKm, daysPerWeek)) }));
}

/** Sharing a trip between two people halves the per-person figure. */
export function carpoolSaving({ mode, oneWayKm, daysPerWeek }) {
  if (!MODES[mode]) return null;
  return withRange(annualKg(mode, oneWayKm, daysPerWeek) / 2);
}
