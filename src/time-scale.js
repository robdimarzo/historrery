// The compressed time scale.
//
// Every position on the timeline is a number t from 0 (MIN_YEAR) to 1 (now).
// Years map to t logarithmically by "years before now", so the deep past is
// squeezed and recent centuries get more room. Years are astronomical
// (1 BCE = 0, 2 BCE = -1), matching events.json.

export const MIN_YEAR = -10000;
export const NOW = new Date().getFullYear();

// Softness of the compression. Lower = more stretch near the present.
// 100 puts 1 CE at ~36% and 1500 at ~62% of the width.
const SOFTNESS = 100;

const u = (year) => Math.log(NOW - year + SOFTNESS);
const U_MIN = u(MIN_YEAR);
const U_NOW = u(NOW);

export const yearToT = (year) => (U_MIN - u(year)) / (U_MIN - U_NOW);
export const tToYear = (t) => NOW + SOFTNESS - Math.exp(U_MIN - t * (U_MIN - U_NOW));

/** Years only get a thousands comma from five digits up (Chicago style): 3000, 10,000. */
const groupYear = (n) => (n >= 10000 ? n.toLocaleString('en-US') : String(n));

/** Human label for an astronomical year: -9999 → "10,000 BCE", -2999 → "3000 BCE", 476 → "476 CE", 1914 → "1914". */
export function formatYear(year) {
  const y = Math.round(year);
  if (y <= 0) return `${groupYear(1 - y)} BCE`;
  return y < 1000 ? `${y} CE` : String(y);
}

/** How many years the visible window spans on each side of position t. */
export function windowYears(t, halfWidth) {
  const a = tToYear(Math.max(0, t - halfWidth));
  const b = tToYear(Math.min(1, t + halfWidth));
  return (b - a) / 2;
}

/** Round a span of years to something readable: 1234 → 1,200; 37 → 35; 3 → 3. */
export function roundSpan(years) {
  if (years >= 1000) return Math.round(years / 100) * 100;
  if (years >= 100) return Math.round(years / 10) * 10;
  if (years >= 20) return Math.round(years / 5) * 5;
  return Math.max(1, Math.round(years));
}

// Tick candidates go coarse → fine. A finer tick is only kept if it doesn't
// crowd an existing one, so tick density follows the compression and the
// changing step (5,000 → 1,000 → 100 → 10 years) makes the scale visible.
const STEPS = [5000, 1000, 500, 100, 50, 10, 5, 1];

export function makeTicks(widthPx, minGapPx = 72) {
  const accepted = [];
  for (const step of STEPS) {
    const start = Math.ceil(MIN_YEAR / step) * step;
    for (let label = start; label <= NOW; label += step) {
      if (label === 0) continue; // there is no year 0 in BCE/CE counting
      const astro = label < 0 ? label + 1 : label;
      if (astro < MIN_YEAR) continue;
      const x = yearToT(astro) * widthPx;
      if (accepted.every((a) => Math.abs(a.x - x) >= minGapPx)) {
        accepted.push({ x, t: x / widthPx, step, label: label < 0 ? `${groupYear(-label)} BCE` : String(label) });
      }
    }
  }
  return accepted.sort((a, b) => a.x - b.x);
}

export const ERAS = [
  { name: 'Before writing', from: MIN_YEAR, to: -3000 },
  { name: 'Ancient', from: -3000, to: 500 },
  { name: 'Medieval', from: 500, to: 1500 },
  { name: 'Early modern', from: 1500, to: 1800 },
  { name: 'Modern', from: 1800, to: 1945 },
  { name: 'Contemporary', from: 1945, to: NOW },
];
