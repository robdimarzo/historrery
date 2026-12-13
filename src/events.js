// Loading and querying events.

import { formatYear, yearToT } from './time-scale.js';

// The visual "kinds" used for color, in legend order. Each event's kind (and
// its finer type, shown on the shelf chip) is set by scripts/build-events.mjs.
export const KINDS = [
  { id: 'civilization', label: 'Civilization' },
  { id: 'conflict', label: 'Conflict' },
  { id: 'culture', label: 'Culture & ideas' },
  { id: 'settlement', label: 'Settlements' },
  { id: 'disaster', label: 'Disasters' },
];

// Events lasting at least this long are "spans": they stay lit for their whole
// lifetime instead of peaking at a single moment.
const SPAN_MIN_YEARS = 3;

export async function loadEvents(url = '/data/events.json') {
  const events = await fetch(url).then((r) => r.json());
  for (const e of events) {
    e.t = yearToT(e.year);
    e.isSpan = e.end != null && e.end - e.year >= SPAN_MIN_YEARS;
    e.tEnd = e.isSpan ? yearToT(e.end) : null;
    e.kind ??= 'civilization';
  }
  events.sort((a, b) => a.t - b.t);
  spanIndex.set(events, events.filter((e) => e.isSpan));
  return events;
}

const spanIndex = new WeakMap(); // events array → its span events

/** Index of the first event with e.t >= t (events sorted by t). */
export function lowerBound(events, t) {
  let lo = 0, hi = events.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (events[mid].t < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * 1 at the moment (or anywhere inside a span), easing to 0 at the window edge.
 * Spans fade over a longer distance (half × spanFade), so long-lived things
 * rise and fall slowly instead of popping.
 */
function strengthAt(e, t, half, spanFade = 1) {
  const start = e.t;
  const end = e.isSpan ? e.tEnd : e.t;
  const reach = e.isSpan ? half * spanFade : half;
  const d = t < start ? (start - t) / reach : t > end ? (t - end) / reach : 0;
  return 1 - d * d;
}

/**
 * Events visible at position t, each with a strength (0–1), chosen by:
 *  1. score = rank + strength
 *  2. spans limited to `spanShare` of the slots, so long-lived empires
 *     don't crowd out moments
 *  3. each region first gets up to `regionReserve` slots
 *  4. the rest go to the highest scores anywhere, but no region may take more
 *     than `regionCap` of all slots (Wikipedia's European density would
 *     otherwise fill half the map)
 *  5. slots still empty (a quiet era elsewhere) are filled ignoring the cap
 *
 * `bounds` ({ x0, y0, x1, y1 } in projected map units, needs e.x/e.y) limits
 * the contest to events inside that box: a zoomed-in map gives all its slots
 * to what is in view. The region rules still apply, and fade out naturally
 * when only one or two regions are visible (step 5 fills the rest).
 */
export function eventsInWindow(events, t, half, { max = 90, spanShare = 0.35, regionReserve = 0, regionCap = 1, spanFade = 1, bounds = null } = {}) {
  const inView = bounds
    ? (e) => e.x >= bounds.x0 && e.x <= bounds.x1 && e.y >= bounds.y0 && e.y <= bounds.y1
    : () => true;
  const candidates = [];
  for (let i = lowerBound(events, t - half), end = lowerBound(events, t + half); i < end; i++) {
    const e = events[i];
    if (e.isSpan || !inView(e)) continue; // spans handled below
    const strength = strengthAt(e, t, half);
    if (strength > 0) candidates.push({ event: e, strength });
  }
  const reach = half * spanFade;
  for (const e of spanIndex.get(events) ?? []) {
    if (e.t > t + reach || e.tEnd < t - reach || !inView(e)) continue;
    const strength = strengthAt(e, t, half, spanFade);
    if (strength > 0) candidates.push({ event: e, strength });
  }
  candidates.sort((a, b) => b.event.rank + b.strength - (a.event.rank + a.strength));

  const chosen = new Set();
  const maxSpans = Math.round(max * spanShare);
  const maxPerRegion = Math.max(regionReserve, Math.ceil(max * regionCap));
  const perRegion = {};
  let spans = 0;
  const take = (c, limit = Infinity) => {
    const r = c.event.region;
    if (chosen.size >= max || chosen.has(c) || (perRegion[r] ?? 0) >= limit) return false;
    if (c.event.isSpan) {
      if (spans >= maxSpans) return false;
      spans++;
    }
    chosen.add(c);
    perRegion[r] = (perRegion[r] ?? 0) + 1;
    return true;
  };

  if (regionReserve > 0) for (const c of candidates) take(c, regionReserve);
  for (const c of candidates) take(c, maxPerRegion);
  for (const c of candidates) take(c);
  return [...chosen];
}

/** "1299 – 1922" for spans, "c. 3,000 BCE" for fuzzy points, "1453" otherwise. */
// What a place's single date means (set by build-events.mjs from Wikidata inception).
const DATE_ROLE = { founded: 'Founded', built: 'Built', protected: 'Protected', created: 'Created' };

/** Date line for the detail shelf: "Founded 706 BCE", spans and plain years otherwise. */
export function longDateLabel(e) {
  if (e.isSpan) return `${dateLabel(e)} · ${(e.end - e.year).toLocaleString('en-US')} years`;
  const role = DATE_ROLE[e.dateRole];
  return role ? `${role} ${dateLabel(e)}` : dateLabel(e);
}

export function dateLabel(e) {
  if (e.isSpan) return `${formatYear(e.year)} – ${e.ongoing ? 'present' : formatYear(e.end)}`;
  const approx = e.datePrecision === 'century' || e.datePrecision === 'millennium' || e.datePrecision === 'decade';
  return `${approx ? 'c. ' : ''}${formatYear(e.year)}`;
}

export function distanceKm(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** Read a numeric custom property (our behavior tunables live in tokens.css). */
export function cssNumber(el, name, fallback) {
  const v = parseFloat(getComputedStyle(el).getPropertyValue(name));
  return Number.isFinite(v) ? v : fallback;
}
