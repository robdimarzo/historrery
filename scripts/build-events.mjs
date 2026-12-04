// Merge raw Wikidata results into one clean events.json and print a coverage report.
//
// Usage: node scripts/build-events.mjs

import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { regionOf } from '../src/regions.js';
import { DETAIL_SHARDS, shardOf } from '../src/details.js';
import { CATEGORIES } from './fetch-wikidata.mjs';

export { regionOf };

const RAW_DIR = new URL('../data/raw/', import.meta.url);
const OUT_FILE = new URL('../public/data/events.json', import.meta.url);
const CURATION = new URL('../data/curation.json', import.meta.url);
const DETAILS_CACHE = new URL('../data/cache/event-details.json', import.meta.url);
const DETAILS_DIR = new URL('../public/data/details/', import.meta.url);

const MIN_YEAR = -10000;
const MAX_YEAR = new Date().getFullYear();

const PRECISION = { 6: 'millennium', 7: 'century', 8: 'decade', 9: 'year', 10: 'month', 11: 'day' };
const PRECISION_CODE = Object.fromEntries(Object.entries(PRECISION).map(([k, v]) => [v, Number(k)]));

const ERAS = [
  [-10000, -3000, '10000–3000 BCE'],
  [-3000, -1000, '3000–1000 BCE'],
  [-1000, 1, '1000 BCE–1 CE'],
  [1, 500, '1–500'],
  [500, 1000, '500–1000'],
  [1000, 1500, '1000–1500'],
  [1500, 1800, '1500–1800'],
  [1800, 1900, '1800–1900'],
  [1900, 1950, '1900–1950'],
  [1950, MAX_YEAR + 1, '1950–now'],
];
const eraOf = (y) => ERAS.find(([a, b]) => y >= a && y < b)?.[2] ?? 'out of range';

// Notability bars per category (from the fetch script's CATEGORIES): { core: bar in Europe/Middle East, min: bar elsewhere }.
// Read from the current definitions, so raising a bar needs no re-fetch.
const BARS = new Map(CATEGORIES.filter((c) => !c.include).map((c) => [c.id, { core: c.coreLinks ?? c.minLinks, min: c.minLinks }]));
const CORE_REGIONS = new Set(['Europe', 'Middle East']);

async function loadRaw(curation) {
  const files = (await readdir(RAW_DIR)).filter((f) => f.endsWith('.json'));
  const all = [];
  for (const f of files) {
    const { category, rows } = JSON.parse(await readFile(new URL(f, RAW_DIR), 'utf8'));
    for (const r of rows) {
      // Hand-picked items carry the category curation.json gives them:
      // "Q…": "movement", or "Q…": { "category": "invention", year, lat, lon, why… }.
      const pick = curation.include?.[r.id];
      const cat = category.include ? (pick?.category ?? pick) : category.id;
      if (cat) all.push({ ...r, category: cat, included: Boolean(category.include) });
    }
  }
  return all;
}

/** Notable enough for its region under at least one of its categories? */
function passesBar(r) {
  if (r.included || r.curated) return true; // hand-picked or hand-fixed: always keep
  const core = CORE_REGIONS.has(r.region);
  return [...r.categories].some((c) => {
    const bar = BARS.get(c);
    return !bar || r.links >= (core ? bar.core : bar.min);
  });
}

function merge(rows) {
  const byId = new Map();
  for (const r of rows) {
    const cur = byId.get(r.id);
    const coord = r.lat == null ? null : [r.lat, r.lon];
    if (!cur) {
      byId.set(r.id, { ...r, categories: new Set([r.category]), coords: coord ? [coord] : [] });
      continue;
    }
    cur.categories.add(r.category);
    cur.included ||= r.included;
    if (coord && !cur.coords.some(([a, b]) => a === coord[0] && b === coord[1])) cur.coords.push(coord);
    if (r.end != null && (cur.end == null || r.end > cur.end)) cur.end = r.end;
    cur.partOf ??= r.partOf;
    // Multiple date statements: prefer the most precise, then the earliest.
    if (r.year == null) continue;
    if (cur.year == null || r.precision > cur.precision || (r.precision === cur.precision && r.year < cur.year)) {
      cur.year = r.year;
      cur.precision = r.precision;
    }
  }
  return [...byId.values()];
}

// Items without their own coordinate get one row per location (Wikidata P276),
// e.g. World War I: Europe, Africa, the Atlantic… Taking the first row put it in
// the Congo. Use the medoid instead: the listed location closest to all the
// others. Obvious misses are corrected by hand in data/curation.json.
function medoid(coords) {
  if (coords.length <= 2) return coords[0];
  let best = coords[0], bestSum = Infinity;
  for (const p of coords) {
    const sum = coords.reduce((acc, q) => acc + km({ lat: p[0], lon: p[1] }, { lat: q[0], lon: q[1] }), 0);
    if (sum < bestSum) [best, bestSum] = [p, sum];
  }
  return best;
}

// Wikidata sometimes has no English label even when there's an English article
// (Caral). Fall back to the article title.
function titleOf(r) {
  if (r.title && !/^Q\d+$/.test(r.title)) return r.title;
  if (!r.wikipedia) return null;
  return decodeURIComponent(r.wikipedia.split('/wiki/')[1] ?? '').replace(/_/g, ' ') || null;
}

/** Apply data/curation.json "fix" entries. Returns the ids it changed. */
function applyFixes(items, fixes) {
  const byId = new Map(items.map((r) => [r.id, r]));
  const applied = new Set(), missing = [];
  for (const [id, fix] of Object.entries(fixes)) {
    const r = byId.get(id);
    if (!r) { missing.push(id); continue; }
    if (fix.drop) r.drop = true;
    if (fix.title) r.title = fix.title;
    if ('year' in fix) r.year = fix.year;
    if ('end' in fix) r.end = fix.end;
    if (fix.precision) r.precision = PRECISION_CODE[fix.precision];
    if ('lat' in fix) [r.lat, r.lon, r.fixedPlace] = [fix.lat, fix.lon, true];
    if (fix.dateRole) r.dateRole = fix.dateRole;
    if (fix.kind) r.kind = fix.kind;
    if (fix.type) r.type = fix.type;
    r.curated = true;
    applied.add(id);
  }
  return { applied, missing };
}

// Place items are dated by Wikidata "inception" (P571), which means different
// things: a city's founding, a building's construction, or (for parks, reserves
// and natural sites) the year it was protected or inscribed. The shelf says which.
// Heuristic on title + description; curation.json "dateRole" overrides it.
const PROTECTED_WORDS = /\b(parks?|reserves?|protected|sanctuary|national monument|conservation area|biosphere|wilderness|world heritage|unesco)\b/i;
// Natural features: matched in the title, or as the head of the description
// ("coral reef in…", not "church in the Valley of…").
const NATURAL_WORDS = /\b(fjord|island|reef|delta|mountains?|mountain range|lakes?|forests?|rainforests?|glacier|cave|valley|desert|wetland|region|area)\b/i;
const PROTECTED_SINCE = 1850; // nothing earlier is a protection date
const SETTLEMENT_CLASSES = /\b(city|cities|polis|settlement|town|village|tell|city-state|colony|urban area|castrum|emporium|municipality|unincorporated community|hillfort|oppidum)\b/i;
const BUILDING_CLASSES = /\b(gate|tower|walls?|pass|fort\w*|castle|palace|church|cathedral|basilica|temple|mosque|building|house|villa|bridge|railway)\b/i;
const isBuilding = (r) => ['museum', 'library', 'sculpture'].some((c) => r.categories.has(c))
  && (r.classes ?? []).some((k) => BUILDING_CLASSES.test(k));

// Built works, by class or as the head of the description ("Buddhist temple in…").
const MONUMENT_WORDS = /\b(temples?|church(es)?|cathedral|basilica|mosques?|synagogue|shrines?|monaster(y|ies)|abbey|pagoda|stupa|pyramids?|tombs?|mausoleum|necropolis|palace|castle|château|fort|fortress|citadel|walls?|arch|amphitheat\w*|theat(re|er)|statue|monument|memorial|megalith\w*|stone circle|dolmen|henge|rock art|prehistoric art|geoglyphs?|gardens?|observatory|library|lighthouse|aqueduct|bridge|canal|opera house|square|building|structure|architectural|domus|villa|baths|tower|gate|minaret|madrasa|museum|caves|columns?|pillars?|obelisks?|buddha|relief|rider|roads?|way|hall|archives?|cemetery|mines?|circus|stadium|forum|monuments|enclosures?|mounds?|lyceum|factory|mill|mines?|works)\b/i;

function dateRoleOf(r) {
  if (r.dateRole) return r.dateRole;
  const c = r.categories;
  if (c.has('city') || c.has('ancientcity')) return 'founded';
  if (!c.has('heritage') && !c.has('archaeology')) {
    // A palace that houses a museum, a cathedral listed as a library, a gate
    // listed as a sculpture: dated by the building, and shown as a Monument.
    if (isBuilding(r)) return 'built';
    if (c.has('painting') || c.has('sculpture')) return 'created';
    if (c.has('university') || c.has('library') || c.has('museum')) return 'founded';
    return null;
  }
  const desc = r.description ?? '';
  const head = desc.split(/\s(?:in|on|of|at|near|along|located|between|and)\s/i)[0];
  if (r.year >= PROTECTED_SINCE
    && (PROTECTED_WORDS.test(`${r.title} ${desc}`) || NATURAL_WORDS.test(`${r.title} ${head}`))) return 'protected';
  // Wikidata classes (fetched for heritage and archaeology) decide first: a
  // "tell" or "polis" is a former settlement, a "temple" or "castle" a monument.
  // Judge each class on its own: "city wall" is a monument, not a city.
  const classes = r.classes ?? [];
  if (classes.some((c) => SETTLEMENT_CLASSES.test(c) && !MONUMENT_WORDS.test(c))) return 'founded';
  if (classes.some((c) => MONUMENT_WORDS.test(c)) || MONUMENT_WORDS.test(head) || MONUMENT_WORDS.test(r.title)) return 'built';
  // No clear evidence of a monument: treat it as a (former) settlement site.
  return 'founded';
}

// Place-like items (a city, its archaeological tell, its heritage listing) often
// describe the same thing. Merge them when close in space and time.
const PLACE_LIKE = new Set(['city', 'heritage', 'archaeology', 'ancientcity']);
// Institutions and artworks: their founding or making is the event, not their lifetime.
const POINT_ONLY = new Set(['university', 'library', 'museum', 'painting', 'sculpture']);
const km = (a, b) => {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat), dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
};

function dedupePlaces(items) {
  const places = items.filter((r) => [...r.categories].every((c) => PLACE_LIKE.has(c)));
  places.sort((a, b) => b.links - a.links); // keep the best-known one
  const removed = new Set();
  const merges = [];
  for (let i = 0; i < places.length; i++) {
    const keep = places[i];
    if (removed.has(keep.id)) continue;
    for (let j = i + 1; j < places.length; j++) {
      const other = places[j];
      if (removed.has(other.id)) continue;
      // Only city ↔ site pairs (e.g. Jericho ↔ Tell es-Sultan); two monuments
      // in the same city are different things.
      const oneIsCity = keep.categories.has('city') !== other.categories.has('city');
      if (oneIsCity && Math.abs(keep.year - other.year) <= 50 && km(keep, other) <= 3) {
        removed.add(other.id);
        other.categories.forEach((c) => keep.categories.add(c));
        merges.push(`${other.title} → ${keep.title}`);
      }
    }
  }
  return { items: items.filter((r) => !removed.has(r.id)), merges };
}

// Raw sitelink counts favor modern capitals and Europe (Wikipedia's own bias).
// rank = average of two percentiles: within the event's category, and within
// its category *in its region*. So a famous eruption competes with other
// eruptions, and a famous African battle competes with other African battles.
// Small category×region groups fall back to the category percentile.
const MIN_GROUP = 8;

// Two extra bars, applied once kinds are known.
// A battle or siege that is part of a war already on the map needs a much
// higher bar: the war's bubble speaks for its minor battles (the American Civil
// War alone had 65). Hand-picked or hand-fixed battles always stay.
const IN_WAR_BAR = { core: 40, min: 25 };
// Monuments come from the heritage and archaeology lists, whose bars admit
// minor castles; a monument needs a little more.
const MONUMENT_BAR = { core: 30, min: 15 };
// Universities: every historic founding, but after 1800 only the famous ones
// (otherwise 19th-century American state universities fill the map).
const UNIVERSITY_LATE = { after: 1800, links: 70 };
const BATTLE_LIKE = new Set(['battle', 'siege']);

function dropMinorBattles(items) {
  const onMap = new Set(items.map((r) => r.id));
  const dropped = [];
  const kept = items.filter((r) => {
    if (r.curated || r.included) return true;
    const core = CORE_REGIONS.has(r.region);
    if (kindOf(r).type === 'Monument') {
      if (r.links >= (core ? MONUMENT_BAR.core : MONUMENT_BAR.min)) return true;
      dropped.push(r);
      return false;
    }
    if (kindOf(r).type === 'University' && r.year > UNIVERSITY_LATE.after && r.links < UNIVERSITY_LATE.links) {
      dropped.push(r);
      return false;
    }
    if (!onMap.has(r.partOf) || ![...r.categories].every((c) => BATTLE_LIKE.has(c))) return true;
    const bar = core ? IN_WAR_BAR.core : IN_WAR_BAR.min;
    if (r.links >= bar) return true;
    dropped.push(r);
    return false;
  });
  return { kept, dropped };
}

function addRank(items) {
  const groups = {};
  const push = (k, v) => (groups[k] ??= []).push(v);
  for (const r of items) {
    for (const c of r.categories) {
      push(c, r.links);
      push(`${c}|${r.region}`, r.links);
    }
  }
  for (const list of Object.values(groups)) list.sort((a, b) => a - b);
  const pct = (list, v) => {
    let lo = 0, hi = list.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; list[mid] < v ? (lo = mid + 1) : (hi = mid); }
    return list.length > 1 ? lo / (list.length - 1) : 1;
  };
  for (const r of items) {
    r.rank = Math.max(...[...r.categories].map((c) => {
      const cat = pct(groups[c], r.links);
      const local = groups[`${c}|${r.region}`];
      return local.length >= MIN_GROUP ? (cat + pct(local, r.links)) / 2 : cat;
    }));
  }
}

// ── Kinds (legend color) and types (shelf chip) ──────────────────────────────
// An item can be in several categories; the first one in this list decides.
// Most specific first: a siege that is also a battle is a siege.
const CATEGORY_ORDER = [
  // Conflict
  ['peacetreaty', 'conflict', 'Peace treaty'], ['genocide', 'conflict', 'Genocide'],
  ['massacre', 'conflict', 'Massacre'], ['assassination', 'conflict', 'Assassination'],
  ['siege', 'conflict', 'Siege'], ['battle', 'conflict', 'Battle'], ['invasion', 'conflict', 'Invasion'],
  ['conquest', 'conflict', 'Conquest'], ['revolution', 'conflict', 'Revolution'], ['war', 'conflict', 'War'],
  // Disasters
  ['pandemic', 'disaster', 'Pandemic'], ['famine', 'disaster', 'Famine'], ['eruption', 'disaster', 'Eruption'],
  ['earthquake', 'disaster', 'Earthquake'], ['flood', 'disaster', 'Flood'], ['fire', 'disaster', 'Fire'],
  // Civilization
  ['dynasty', 'civilization', 'Dynasty'], ['culture', 'civilization', 'Culture'], ['state', 'civilization', 'State'],
  ['treaty', 'civilization', 'Treaty'], ['historical', 'civilization', 'Event'],
  // Culture & ideas (hand-picked in curation.json)
  ['religion', 'culture', 'Religion'], ['invention', 'culture', 'Invention'], ['discovery', 'culture', 'Discovery'],
  ['work', 'culture', 'Written work'], ['transformation', 'culture', 'Transformation'], ['movement', 'culture', 'Movement'],
  ['university', 'culture', 'University'], ['library', 'culture', 'Library'],
  ['painting', 'culture', 'Painting'], ['sculpture', 'culture', 'Sculpture'],
  // Settlements
  ['ancientcity', 'settlement', 'Ancient city'], ['city', 'settlement', 'City'],
  ['archaeology', 'settlement', 'Archaeological site'], ['heritage', 'settlement', 'Historic site'],
  // After the places, so the Colosseum (also a museum) stays a Monument.
  ['museum', 'culture', 'Museum'],
];

/** { kind, type } for an item, after curation and date roles are known. */
function kindOf(r) {
  const [, kind, type] = CATEGORY_ORDER.find(([c]) => r.categories.has(c)) ?? [null, 'civilization', 'Event'];
  // Places dated by construction (Taj Mahal, Stonehenge) are works of culture, not settlements.
  const built = kind === 'settlement' && dateRoleOf(r) === 'built';
  const protectedPlace = kind === 'settlement' && dateRoleOf(r) === 'protected';
  return {
    kind: r.kind ?? (built || protectedPlace ? 'culture' : kind),
    type: r.type ?? (built || (kind === 'culture' && dateRoleOf(r) === 'built') ? 'Monument' : protectedPlace ? 'Protected area' : type),
  };
}

function toEvent(r) {
  return {
    id: r.id,
    title: r.title,
    year: r.year,
    end: r.end,
    datePrecision: PRECISION[r.precision] ?? 'unknown',
    ...(dateRoleOf(r) && { dateRole: dateRoleOf(r) }),
    ...kindOf(r),
    lat: +r.lat.toFixed(3),
    lon: +r.lon.toFixed(3),
    region: r.region,
    partOf: r.partOf,
    summary: r.description,
    image: r.image,
    importance: r.links,
    rank: +r.rank.toFixed(3),
    categories: [...r.categories],
    source: { wikidata: `https://www.wikidata.org/wiki/${r.id}`, wikipedia: r.wikipedia },
    curated: Boolean(r.curated),
  };
}

// ── Shelf details (from scripts/fetch-details.mjs) ──────────────────────────

// Wikipedia intros: the first paragraph, plus the second if the first is short.
// Plain-text extracts leave husks where pronunciations were ("( ; Japanese…)").
const INTRO_MIN = 280, INTRO_MAX = 1100;
function trimIntro(text) {
  if (!text || /may refer to:?\s*$/.test(text.split('\n')[0])) return null; // disambiguation page
  const clean = text
    // A bracket starting with a space held a pronunciation the extract removed:
    // "( THEEBZ; Greek: Θήβα)" → "(Greek: Θήβα)", "( or )" → "". One level of
    // nested brackets is allowed inside: "( TRON(D)-hyme; …)".
    .replace(/[ \t]?\(\s(?:[^()]|\([^()]*\))*\)/g, (m) => {
      const inner = m.slice(m.indexOf('(') + 1, -1);
      const semi = inner.search(/;(?![^()]*\))/); // first semicolon outside nested brackets
      const rest = semi < 0 ? '' : inner.slice(semi + 1).replace(/\s+/g, ' ').trim();
      return rest ? ` (${rest})` : '';
    })
    .replace(/\(\s*(?:[;,]\s*)+/g, '(') // leftover leading punctuation: "(, ; Japanese…"
    .replace(/\s*\(\s*\)/g, '')
    .replace(/ {2,}/g, ' ');
  const paras = clean.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  let out = paras[0] ?? '';
  if (out.length < INTRO_MIN && paras[1]) out += `\n\n${paras[1]}`;
  if (out.length > INTRO_MAX) {
    const cut = out.slice(0, INTRO_MAX);
    out = `${cut.slice(0, Math.max(cut.lastIndexOf('. '), 200) + 1)} …`;
  }
  return out || null;
}

// Deaths/casualties: one or more statements, maybe ranges, maybe one per side.
// Statements without a side are totals; otherwise add the sides up.
function countRange(list) {
  if (!list?.length) return null;
  const span = (xs) => [Math.min(...xs.map((x) => x.lower ?? x.amount)), Math.max(...xs.map((x) => x.upper ?? x.amount))];
  const totals = list.filter((x) => !x.part);
  let low, high;
  if (totals.length) [low, high] = span(totals);
  else {
    const sides = Object.values(Object.groupBy(list, (x) => x.part));
    [low, high] = sides.map(span).reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0]);
  }
  if (!(high > 0)) return null;
  return { low: Math.round(low), high: Math.round(high) };
}

const REL_MAX = 30;
function detailsOf(d) {
  if (!d) return null;
  const out = {};
  const intro = trimIntro(d.intro);
  if (intro) out.intro = intro;
  for (const k of ['deaths', 'casualties']) {
    const r = countRange(d.counts?.[k]);
    if (r) out[k] = r;
  }
  for (const [k, list] of Object.entries(d.rel ?? {})) {
    out.rel ??= {};
    out.rel[k] = list.slice(0, REL_MAX).map((x) => (x.label === x.id ? { id: x.id } : x));
  }
  return Object.keys(out).length ? out : null;
}

async function writeDetails(events) {
  let cache;
  try { cache = JSON.parse(await readFile(DETAILS_CACHE, 'utf8')); } catch {
    console.log('\nNo data/cache/event-details.json yet: run `npm run data:details`, then build again.');
    return;
  }
  const shards = Array.from({ length: DETAIL_SHARDS }, () => ({}));
  let n = 0, bytes = 0;
  for (const e of events) {
    const d = detailsOf(cache[e.id]);
    const s = shardOf(e.id);
    if (d && s != null) (shards[s][e.id] = d), n++;
  }
  await rm(DETAILS_DIR, { recursive: true, force: true });
  await mkdir(DETAILS_DIR, { recursive: true });
  for (const [i, shard] of shards.entries()) {
    const json = JSON.stringify(shard);
    bytes += json.length;
    await writeFile(new URL(`${i}.json`, DETAILS_DIR), json);
  }
  const has = (fn) => events.filter((e) => fn(detailsOf(cache[e.id]) ?? {})).length;
  console.log(`\nShelf details: ${n} events in ${DETAIL_SHARDS} shards, ${(bytes / 1024 / DETAIL_SHARDS).toFixed(0)} KB per shard on average (before gzip)`);
  console.log(`  intro ${has((d) => d.intro)} · deaths/casualties ${has((d) => d.deaths || d.casualties)} · participants ${has((d) => d.rel?.participant)} · cause/effect ${has((d) => d.rel?.cause || d.rel?.effect || d.rel?.immediateCause)}`);
}

function table(title, counts, total) {
  console.log(`\n${title}`);
  const max = Math.max(...Object.values(counts));
  for (const [k, v] of Object.entries(counts)) {
    const bar = '█'.repeat(Math.round((v / max) * 30));
    console.log(`  ${k.padEnd(22)} ${String(v).padStart(5)}  ${((v / total) * 100).toFixed(1).padStart(5)}%  ${bar}`);
  }
}

const count = (items, fn) => items.reduce((acc, x) => ((acc[fn(x)] = (acc[fn(x)] ?? 0) + 1), acc), {});

async function main() {
  const curation = JSON.parse(await readFile(CURATION, 'utf8'));
  const raw = await loadRaw(curation);
  const merged = merge(raw);
  for (const r of merged) {
    r.title = titleOf(r);
    [r.lat, r.lon] = medoid(r.coords) ?? [null, null];
  }
  // Hand-picked entries given as objects carry their own fixes (date, place, why).
  const pickFixes = Object.entries(curation.include ?? {}).filter(([, v]) => typeof v === 'object');
  const fixes = { ...Object.fromEntries(pickFixes.map(([id, { category, ...fix }]) => [id, fix])) };
  for (const [id, fix] of Object.entries(curation.fix ?? {})) fixes[id] = { ...fixes[id], ...fix };
  const { applied, missing } = applyFixes(merged, fixes);

  const dropped = { curated: 0, noLabel: 0, noDate: 0, noPlace: 0, outOfRange: 0, nullIsland: 0, protectedArea: 0, belowRegionalBar: 0 };
  const unplaced = [];
  let startsClamped = 0;
  const filtered = merged.filter((r) => {
    if (r.drop) return dropped.curated++, false;
    if (!r.title) return dropped.noLabel++, false;
    if (r.year == null) return dropped.noDate++, false;
    if (r.lat == null) return unplaced.push(r), dropped.noPlace++, false;
    // Long-lived cultures that began before our timeline (Jōmon, 13,000 BCE)
    // still matter inside it: start them at the timeline's edge.
    if (r.year < MIN_YEAR && r.end != null && r.end > MIN_YEAR) {
      r.year = MIN_YEAR;
      r.precision = 6; // millennium: shown as "c."
      startsClamped++;
    }
    if (r.year < MIN_YEAR || r.year > MAX_YEAR) return dropped.outOfRange++, false;
    if (r.lat === 0 && r.lon === 0) return dropped.nullIsland++, false;
    r.region = regionOf(r.lat, r.lon);
    // A park's date is when it was protected, rarely a milestone. Keep only hand-picked ones.
    if (dateRoleOf(r) === 'protected' && !r.curated && !r.included) return dropped.protectedArea++, false;
    if (!passesBar(r)) return dropped.belowRegionalBar++, false;
    return true;
  });
  for (const r of filtered) {
    // Keep an end year only if it makes sense; same-year ends are just points.
    if (r.end != null && (r.end <= r.year || r.end > MAX_YEAR)) r.end = null;
    // For cities and sites, "end" means abandonment after centuries or millennia
    // of occupation. That's not an event; it would stay lit forever. Points only.
    if ([...r.categories].every((c) => PLACE_LIKE.has(c) || POINT_ONLY.has(c))) r.end = null;
  }
  const { items: deduped, merges } = dedupePlaces(filtered);
  const { kept, dropped: minorBattles } = dropMinorBattles(deduped);
  addRank(kept);

  const events = kept.map(toEvent).sort((a, b) => a.year - b.year || b.importance - a.importance);
  await writeFile(OUT_FILE, JSON.stringify(events));
  await writeDetails(events);

  console.log(`Raw rows: ${raw.length}  →  unique items: ${merged.length}  →  kept: ${events.length}`);
  console.log(`Dropped: ${JSON.stringify(dropped)}  Merged near-duplicate places: ${merges.length}`);
  const isMonument = (r) => kindOf(r).type === 'Monument';
  const isUniversity = (r) => kindOf(r).type === 'University';
  for (const [label, list] of [
    ['Minor battles inside a war on the map', minorBattles.filter((r) => !isMonument(r) && !isUniversity(r))],
    ['Minor monuments', minorBattles.filter(isMonument)],
    [`Universities founded after ${UNIVERSITY_LATE.after} below ${UNIVERSITY_LATE.links} links`, minorBattles.filter(isUniversity)],
  ]) {
    console.log(`${label}: ${list.length} dropped (e.g. ${list.sort((a, b) => b.links - a.links).slice(0, 8).map((r) => r.title).join('; ')})`);
  }
  if (startsClamped) console.log(`Started at ${MIN_YEAR} (began earlier, lasted into the timeline): ${startsClamped}`);
  console.log(`  e.g. ${merges.slice(0, 6).join('; ')}`);
  console.log(`Curation: ${applied.size} fixes applied${missing.length ? `; not in the data (stale?): ${missing.join(', ')}` : ''}`);
  if (unplaced.length) {
    const top = unplaced.sort((a, b) => b.links - a.links).slice(0, 10);
    console.log(`No coordinates (add lat/lon in data/curation.json to include): ${top.map((r) => `${r.title} ${r.id}`).join('; ')}`);
  }
  const spans = events.filter((e) => e.end != null && e.end - e.year >= 3);
  const partOf = events.filter((e) => e.partOf).length;
  console.log(`Long events (≥3 years): ${spans.length}  ·  with "part of": ${partOf}`);
  console.log(`  longest: ${[...spans].sort((a, b) => b.end - b.year - (a.end - a.year)).slice(0, 5).map((e) => `${e.title} (${e.end - e.year} yrs)`).join('; ')}`);

  const N = events.length;
  table('By era', Object.fromEntries(ERAS.map(([, , l]) => [l, events.filter((e) => eraOf(e.year) === l).length])), N);
  table('By region', count(events, (e) => regionOf(e.lat, e.lon)), N);
  table('By category (an event can have several)', count(events.flatMap((e) => e.categories.map((c) => ({ c }))), (x) => x.c), N);
  table('By date precision', count(events, (e) => e.datePrecision), N);

  // Era × region grid: the most useful view for "what was happening where at the same time".
  const regions = [...new Set(events.map((e) => regionOf(e.lat, e.lon)))].sort();
  console.log('\nEra × region');
  console.log('  ' + ''.padEnd(16) + regions.map((r) => r.slice(0, 9).padStart(10)).join(''));
  for (const [, , l] of ERAS) {
    const inEra = events.filter((e) => eraOf(e.year) === l);
    console.log('  ' + l.padEnd(16) + regions.map((r) => String(inEra.filter((e) => regionOf(e.lat, e.lon) === r).length).padStart(10)).join(''));
  }

  const withImage = events.filter((e) => e.image).length;
  const withWiki = events.filter((e) => e.source.wikipedia).length;
  const withSummary = events.filter((e) => e.summary).length;
  console.log(`\nHas image: ${withImage} (${((withImage / N) * 100).toFixed(0)}%)  Has en.wikipedia: ${withWiki} (${((withWiki / N) * 100).toFixed(0)}%)  Has summary: ${withSummary} (${((withSummary / N) * 100).toFixed(0)}%)`);

  console.log('\nOldest 12:');
  for (const e of events.slice(0, 12)) console.log(`  ${String(e.year).padStart(6)}  ${e.datePrecision.padEnd(10)} ${e.title}  [${e.categories}]`);
  console.log('\nTop by raw sitelinks:');
  for (const e of [...events].sort((a, b) => b.importance - a.importance).slice(0, 8)) console.log(`  ${String(e.year).padStart(6)}  ${String(e.importance).padStart(3)} links  ${e.title}`);
  console.log('\nSample of rank ≥ 0.98:');
  const top = events.filter((e) => e.rank >= 0.98);
  for (const e of top.filter((_, i) => i % Math.ceil(top.length / 14) === 0)) console.log(`  ${String(e.year).padStart(6)}  ${e.title}  [${e.categories}] ${e.region}`);
  const topN = [...events].sort((a, b) => b.rank - a.rank).slice(0, 500);
  table('Region share of the 500 highest-ranked events', count(topN, (e) => e.region), topN.length);
}

// Only run when called directly, so other scripts can import regionOf().
if (import.meta.url === `file://${process.argv[1]}`) main();
