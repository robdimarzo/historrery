// Territories (Cliopatria polities) as shelf/timeline entries.
//
// A polity whose Wikidata ID matches one of our events simply uses that event.
// Every other polity gets an entry shaped like an event, with id "T<index>",
// so the shelf, timeline span bar and selection all work the same way.

import { regionOf } from './regions.js';
import { NOW, yearToT } from './time-scale.js';

// Cliopatria counts years without a year 0 (-1 = 1 BCE); we use astronomical years.
export const fromCliopatriaYear = (y) => (y < 0 ? y + 1 : y);

// Cliopatria stops at its release year (2024). Anything that still exists then
// is treated as still existing today, with its last known borders.
export const isOngoing = (toYear, dataEnd) => dataEnd != null && toYear >= dataEnd;

export const territoryId = (index) => `T${index}`;

export async function loadTerritories(url = '/data/territories.json') {
  try {
    const res = await fetch(url);
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

/**
 * The finer shapes, for zoomed-in views: { paths, rows } where rows[i] is the
 * index into paths for row i of territories.json (-1 = keep the coarse one).
 */
export async function loadTerritoryDetail(url = '/data/territories-detail.json') {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`territory detail: HTTP ${res.status}`);
  return res.json();
}

/**
 * For each polity: the id to select when it's clicked (its event's id if we
 * have one, else "T<index>"), plus event-shaped entries for the ones without.
 */
export function territoryEntries(territories, events) {
  const eventIds = new Set(events.map((e) => e.id));
  const selectIds = [];
  const entries = [];

  territories.polities.forEach((p, i) => {
    if (p.w && eventIds.has(p.w)) {
      selectIds.push(p.w);
      return;
    }
    const id = territoryId(i);
    selectIds.push(id);
    const year = fromCliopatriaYear(p.f);
    const ongoing = isOngoing(p.t, territories.dataEnd);
    const end = ongoing ? NOW : fromCliopatriaYear(p.t);
    const [lon, lat] = p.ll ?? [0, 0];
    entries.push({
      id,
      isTerritory: true,
      title: p.n,
      year,
      end,
      ongoing,
      isSpan: end > year,
      t: yearToT(year),
      tEnd: yearToT(end),
      datePrecision: 'year',
      lat,
      lon,
      region: regionOf(lat, lon),
      summary: p.s ?? null,
      image: p.i ?? null,
      kind: 'civilization',
      hue: p.h,
      rank: 0.5,
      categories: ['territory'],
      source: {
        wikidata: p.w ? `https://www.wikidata.org/wiki/${p.w}` : null,
        wikipedia: p.wp ? `https://en.wikipedia.org/wiki/${encodeURIComponent(p.wp.replaceAll(' ', '_'))}` : null,
      },
    });
  });

  return { selectIds, entries };
}
