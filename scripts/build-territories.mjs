// Turn Cliopatria (Seshat Global History Databank, CC BY 4.0) into a small,
// pre-projected territories file for the map.
//
//   Source: https://github.com/Seshat-Global-History-Databank/cliopatria
//   Download + unzip cliopatria.geojson into data/cliopatria/ first.
//
// Usage: npm run data:territories
//
// Output: public/data/territories.json (loaded at startup; coarse, sized for the whole-world view)
//   dataEnd:  last year in the source; rows/polities ending then are "still current"
//   polities: [{ n: name, w: wikidata id, wp: wikipedia title, f: from, t: to, h: palette slot,
//                ll: [lon, lat] centroid of its largest extent, s?: summary, i?: image (from Wikidata) }]
//   paths:    [svg path string, ...]  (deduplicated; many snapshots share a shape)
//   rows:     [{ p: polity index, f: from, t: to, d: path index, c?: [labelX, labelY] }]
//
// and public/data/territories-detail.json (loaded on first zoom-in):
//   paths:    [svg path string, ...]  finer shapes, deduplicated
//   rows:     [path index, ...]  one per row of territories.json, same order (-1 = keep the coarse one)
//
// Paths use relative coordinates ("m516.3 151.5.6.5-.9.6z"): about half the gzip size of absolute ones.
// Years are Cliopatria's: negative = BCE, no year 0 (so -1 = 1 BCE).

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { geoArea, geoCentroid, geoPath } from 'd3-geo';
import { makeProjection } from '../src/projection.js';

const SRC = new URL('../data/cliopatria/cliopatria.geojson', import.meta.url);
const OUT = new URL('../public/data/territories.json', import.meta.url);
const OUT_DETAIL = new URL('../public/data/territories-detail.json', import.meta.url);
// Wikidata descriptions/images, cached so rebuilding doesn't re-query.
const DETAILS_CACHE = new URL('../data/cache/polity-details.json', import.meta.url);
const ENDPOINT = 'https://query.wikidata.org/sparql';
const USER_AGENT = 'historrery-data-spike/0.1 (personal research prototype)';

// Two levels of detail. tolerance: Douglas–Peucker, in degrees (1 map unit ≈ 0.37°);
// minRing: drop islands/slivers smaller than this (deg²; 0.15 ≈ 1,800 km² at the
// equator); digits: decimals of the projected map units.
// Measured 2026-12-13 (docs/territories.md): drawing cost is flat down to 0.04°;
// gzip size is the limit. Past 0.15° the gain is invisible (Cliopatria's own detail).
const COARSE = { tolerance: 0.3, minRing: 0.15, digits: 0 }; // ~410 KB gzip, startup
const DETAIL = { tolerance: 0.05, minRing: 0.05, digits: 2 }; // ~4.6 MB gzip, on zoom
const LABEL_MIN_KM2 = 400_000;  // only big territories get a label position
const PALETTE_SIZE = 8;         // must match --territory-0 … --territory-7 in tokens.css

// ── Geometry helpers ─────────────────────────────────────────────────────────

function simplify(points, tol) {
  if (points.length <= 4) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  const tol2 = tol * tol;
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = points[a], [bx, by] = points[b];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy || 1e-12;
    let maxD = 0, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = points[i];
      const u = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
      const ex = ax + u * dx - px, ey = ay + u * dy - py;
      const d = ex * ex + ey * ey;
      if (d > maxD) (maxD = d), (idx = i);
    }
    if (maxD > tol2) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

const planarArea = (ring) => {
  let s = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  return Math.abs(s / 2);
};

function cleanPolygon(rings, { tolerance, minRing }) {
  const out = [];
  for (const [k, ring] of rings.entries()) {
    const s = simplify(ring, tolerance).map(([x, y]) => [+x.toFixed(3), +y.toFixed(3)]);
    if (s.length < 4 || planarArea(s) < minRing) {
      if (k === 0) return null; // exterior gone → whole polygon gone
      continue;
    }
    out.push(s);
  }
  // d3-geo is spherical: a ring wound the "wrong" way means "everything except
  // this shape". If the polygon covers more than a hemisphere, flip it.
  if (geoArea({ type: 'Polygon', coordinates: out }) > 2 * Math.PI) out.forEach((r) => r.reverse());
  return out;
}

function cleanGeometry(g, level) {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  const kept = polys.map((p) => cleanPolygon(p, level)).filter(Boolean);
  return kept.length ? { type: 'MultiPolygon', coordinates: kept } : null;
}

/**
 * d3's absolute "M651.3,169.2L652,167Z" → relative "m651.3 169.2.7-2.2z".
 * Works in integer steps of 10^-digits, so rounding never drifts along a ring;
 * pairs after an "m" are implicit linetos, so no "l" is needed.
 */
function toRelative(d, digits) {
  const scale = 10 ** digits;
  const num = (v) => {
    const s = String(v / scale);
    return s.replace(/^(-?)0\./, '$1.');
  };
  let out = '';
  let last = ''; // previous number written, to decide if a separator is needed
  const push = (s) => {
    const glue = last && !s.startsWith('-') && !(s.startsWith('.') && last.includes('.'));
    out += (glue ? ' ' : '') + s;
    last = s;
  };
  let px = 0, py = 0, sx = 0, sy = 0;
  for (const [, c, xs, ys] of d.matchAll(/([MLZ])(?:(-?[\d.]+),(-?[\d.]+))?/g)) {
    if (c === 'Z') {
      out += 'z';
      last = '';
      px = sx, py = sy;
      continue;
    }
    const x = Math.round(+xs * scale), y = Math.round(+ys * scale);
    if (c === 'M') {
      out += 'm';
      last = '';
      sx = x, sy = y;
    }
    push(num(x - px));
    push(num(y - py));
    px = x, py = y;
  }
  return out;
}

const hash = (s) => [...s].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) | 0, 7) >>> 0;

// ── Wikidata details (description + image) for every polity ─────────────────

async function fetchDetails(qids) {
  let cache = {};
  try { cache = JSON.parse(await readFile(DETAILS_CACHE, 'utf8')); } catch {}
  const missing = qids.filter((q) => !(q in cache));
  for (let i = 0; i < missing.length; i += 150) {
    const batch = missing.slice(i, i + 150);
    const query = `
SELECT ?item ?desc ?image WHERE {
  VALUES ?item { ${batch.map((q) => `wd:${q}`).join(' ')} }
  OPTIONAL { ?item schema:description ?desc FILTER(LANG(?desc) = "en") }
  OPTIONAL { ?item wdt:P18 ?image }
}`;
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ query }),
    });
    if (!res.ok) throw new Error(`Wikidata HTTP ${res.status}`);
    for (const q of batch) cache[q] ??= {};
    for (const b of (await res.json()).results.bindings) {
      const q = b.item.value.split('/').pop();
      cache[q].s ??= b.desc?.value;
      cache[q].i ??= b.image?.value;
    }
    process.stdout.write(`  details ${Math.min(i + 150, missing.length)}/${missing.length}\r`);
    await new Promise((r) => setTimeout(r, 1000)); // be polite
  }
  await mkdir(new URL('.', DETAILS_CACHE), { recursive: true });
  await writeFile(DETAILS_CACHE, JSON.stringify(cache));
  return cache;
}

// ── Build ────────────────────────────────────────────────────────────────────

const t0 = Date.now();
const { features } = JSON.parse(await readFile(SRC, 'utf8'));
const projection = makeProjection();
const path = geoPath(projection).digits(COARSE.digits);
const detailPath = geoPath(projection).digits(DETAIL.digits);

const polities = [];
const polityIndex = new Map();
const paths = [];
const pathIndex = new Map();
const detailPaths = [];
const detailPathIndex = new Map();
const rows = [];
let dropped = 0;

const addPath = (list, index, d) => {
  let i = index.get(d);
  if (i == null) (i = list.push(d) - 1), index.set(d, i);
  return i;
};

// RELATION rows are overlays like "(X nominally subject to Y)"; polities only for now.
for (const f of features.filter((f) => f.properties.Type === 'POLITY' && f.geometry)) {
  const { Name, FromYear, ToYear, Area, Wikidata, Wikipedia } = f.properties;
  const geometry = cleanGeometry(f.geometry, COARSE);
  if (!geometry) { dropped++; continue; }
  const d = path(geometry);
  if (!d) { dropped++; continue; }
  // The detail level keeps more islands, but rows follow the coarse level, so
  // both files line up row for row.
  const detailGeometry = cleanGeometry(f.geometry, DETAIL);
  const fine = detailGeometry && detailPath(detailGeometry);

  let p = polityIndex.get(Name);
  if (p == null) {
    p = polities.push({ n: Name, w: Wikidata || null, wp: Wikipedia || null, f: FromYear, t: ToYear, h: hash(Name) % PALETTE_SIZE }) - 1;
    polityIndex.set(Name, p);
  }
  polities[p].f = Math.min(polities[p].f, FromYear);
  polities[p].t = Math.max(polities[p].t, ToYear);
  // Remember where the polity was at its largest: used to place it on the globe
  // for "meanwhile, elsewhere" distances.
  if (!(polities[p].maxArea >= Area)) {
    polities[p].maxArea = Area;
    polities[p].ll = geoCentroid(geometry).map((v) => +v.toFixed(2));
  }

  const row = { p, f: FromYear, t: ToYear, d: addPath(paths, pathIndex, toRelative(d, COARSE.digits)) };
  row.fine = fine ? addPath(detailPaths, detailPathIndex, toRelative(fine, DETAIL.digits)) : -1;
  if (Area >= LABEL_MIN_KM2) {
    const [x, y] = path.centroid(geometry);
    if (Number.isFinite(x)) row.c = [Math.round(x), Math.round(y)];
  }
  rows.push(row);
}

rows.sort((a, b) => a.f - b.f);

const details = await fetchDetails([...new Set(polities.map((p) => p.w).filter(Boolean))]);
for (const p of polities) {
  delete p.maxArea;
  const d = details[p.w];
  if (d?.s) p.s = d.s;
  if (d?.i) p.i = d.i;
}
console.log(`\nWith summary: ${polities.filter((p) => p.s).length}/${polities.length}  with image: ${polities.filter((p) => p.i).length}`);

// The dataset's last year (2024 in the current release). Snapshots that reach
// it are the latest known borders; the app carries them on to the present.
const dataEnd = Math.max(...rows.map((r) => r.t));
console.log(`Data ends in ${dataEnd}; ${rows.filter((r) => r.t === dataEnd).length} snapshots continue to the present`);

const detailRows = rows.map((r) => r.fine);
for (const r of rows) delete r.fine;

const source = 'Cliopatria (Seshat Global History Databank), CC BY 4.0';
const json = JSON.stringify({ source, dataEnd, polities, paths, rows });
await writeFile(OUT, json);
const detailJson = JSON.stringify({ source, paths: detailPaths, rows: detailRows });
await writeFile(OUT_DETAIL, detailJson);

const gz = (s) => `${(gzipSync(s).length / 1024).toFixed(0)} KB gzip`;
console.log(`Polities: ${polities.length}  rows: ${rows.length}  unique shapes: ${paths.length} (detail ${detailPaths.length})  dropped (too small): ${dropped}`);
console.log(`Output: territories.json ${(json.length / 1e6).toFixed(2)} MB, ${gz(json)}; territories-detail.json ${(detailJson.length / 1e6).toFixed(2)} MB, ${gz(detailJson)}  in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
