// Loading and querying events.

import { yearToT } from './time-scale.js';

// Wikidata categories → the four visual "kinds" used for color.
const KIND = {
  battle: 'conflict', siege: 'conflict', war: 'conflict', massacre: 'conflict',
  revolution: 'conflict', assassination: 'conflict',
  treaty: 'politics', state: 'politics', historical: 'politics',
  city: 'place', heritage: 'place', archaeology: 'place', ancientcity: 'place',
  earthquake: 'nature', eruption: 'nature',
};

export const KINDS = [
  { id: 'conflict', label: 'Conflict' },
  { id: 'politics', label: 'States & treaties' },
  { id: 'place', label: 'Cities & sites' },
  { id: 'nature', label: 'Natural events' },
];

export async function loadEvents(url = '/data/events.json') {
  const events = await fetch(url).then((r) => r.json());
  for (const e of events) {
    e.t = yearToT(e.year);
    e.kind = KIND[e.categories[0]] ?? 'politics';
  }
  events.sort((a, b) => a.t - b.t);
  return events;
}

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
 * Events inside the window [t - half, t + half], each with a strength from 1
 * (at t) to 0 (at the window edge), capped to the `max` most notable.
 */
export function eventsInWindow(events, t, half, max) {
  const out = [];
  for (let i = lowerBound(events, t - half), end = lowerBound(events, t + half); i < end; i++) {
    const e = events[i];
    const d = (e.t - t) / half;
    const strength = 1 - d * d;
    if (strength > 0) out.push({ event: e, strength });
  }
  out.sort((a, b) => b.event.rank + b.strength - (a.event.rank + a.strength));
  return out.slice(0, max);
}

export function distanceKm(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
