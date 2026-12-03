// Turn Cliopatria (Seshat Global History Databank, CC BY 4.0) into a small,
// pre-projected territories file for the map.
//
//   Source: https://github.com/Seshat-Global-History-Databank/cliopatria
//   Download + unzip cliopatria.geojson into data/cliopatria/ first.
//
// Usage: npm run data:territories
//
// Output: public/data/territories.json
//   polities: [{ n: name, w: wikidata id, wp: wikipedia title, f: from, t: to, h: palette slot }]
//   paths:    [svg path string, ...]  (deduplicated; many snapshots share a shape)
//   rows:     [{ p: polity index, f: from, t: to, d: path index, c?: [labelX, labelY] }]
// Years are Cliopatria's: negative = BCE, no year 0 (so -1 = 1 BCE).

import { readFile, writeFile } from 'node:fs/promises';
import { geoArea, geoPath } from 'd3-geo';
import { makeProjection } from '../src/projection.js';

const SRC = new URL('../data/cliopatria/cliopatria.geojson', import.meta.url);
const OUT = new URL('../public/data/territories.json', import.meta.url);

const TOLERANCE_DEG = 0.3;      // Douglas–Peucker tolerance (~33 km); 1 map px ≈ 0.37°, so this is sub-pixel
const MIN_RING_DEG2 = 0.15;     // drop islands/slivers smaller than this (~1,800 km² at the equator)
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

function cleanPolygon(rings) {
  const out = [];
  for (const [k, ring] of rings.entries()) {
    const s = simplify(ring, TOLERANCE_DEG).map(([x, y]) => [+x.toFixed(3), +y.toFixed(3)]);
    if (s.length < 4 || planarArea(s) < MIN_RING_DEG2) {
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

function cleanGeometry(g) {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  const kept = polys.map(cleanPolygon).filter(Boolean);
  return kept.length ? { type: 'MultiPolygon', coordinates: kept } : null;
}

const hash = (s) => [...s].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) | 0, 7) >>> 0;

// ── Build ────────────────────────────────────────────────────────────────────

const t0 = Date.now();
const { features } = JSON.parse(await readFile(SRC, 'utf8'));
const path = geoPath(makeProjection()).digits(0);

const polities = [];
const polityIndex = new Map();
const paths = [];
const pathIndex = new Map();
const rows = [];
let dropped = 0;

// RELATION rows are overlays like "(X nominally subject to Y)"; polities only for now.
for (const f of features.filter((f) => f.properties.Type === 'POLITY' && f.geometry)) {
  const { Name, FromYear, ToYear, Area, Wikidata, Wikipedia } = f.properties;
  const geometry = cleanGeometry(f.geometry);
  if (!geometry) { dropped++; continue; }
  const d = path(geometry);
  if (!d) { dropped++; continue; }

  let p = polityIndex.get(Name);
  if (p == null) {
    p = polities.push({ n: Name, w: Wikidata || null, wp: Wikipedia || null, f: FromYear, t: ToYear, h: hash(Name) % PALETTE_SIZE }) - 1;
    polityIndex.set(Name, p);
  }
  polities[p].f = Math.min(polities[p].f, FromYear);
  polities[p].t = Math.max(polities[p].t, ToYear);

  let di = pathIndex.get(d);
  if (di == null) (di = paths.push(d) - 1), pathIndex.set(d, di);

  const row = { p, f: FromYear, t: ToYear, d: di };
  if (Area >= LABEL_MIN_KM2) {
    const [x, y] = path.centroid(geometry);
    if (Number.isFinite(x)) row.c = [Math.round(x), Math.round(y)];
  }
  rows.push(row);
}

rows.sort((a, b) => a.f - b.f);
const json = JSON.stringify({ source: 'Cliopatria (Seshat Global History Databank), CC BY 4.0', polities, paths, rows });
await writeFile(OUT, json);

const pathChars = paths.reduce((s, d) => s + d.length, 0);
console.log(`Polities: ${polities.length}  rows: ${rows.length}  unique shapes: ${paths.length}  dropped (too small): ${dropped}`);
console.log(`Output: ${(json.length / 1e6).toFixed(2)} MB (paths ${(pathChars / 1e6).toFixed(2)} MB)  in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
