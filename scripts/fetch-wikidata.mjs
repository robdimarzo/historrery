// Fetch candidate historical events from Wikidata (CC0) via SPARQL.
// Writes one raw JSON file per category into data/raw/.
//
// Usage: node scripts/fetch-wikidata.mjs [categoryId ...]
//   With no arguments, every category below is fetched.

import { mkdir, readFile, writeFile } from 'node:fs/promises';

const ENDPOINT = 'https://query.wikidata.org/sparql';
const USER_AGENT = 'historrery-data-spike/0.1 (personal research prototype)';
const OUT_DIR = new URL('../data/raw/', import.meta.url);
const CURATION = new URL('../data/curation.json', import.meta.url);

// Each category: which items to match, which date property to read, and a
// minimum Wikipedia sitelink count (our rough notability/importance filter).
export const CATEGORIES = [
  // Battles/sieges dominated the first pass (~40%), so their bar is higher.
  { id: 'battle',       label: 'Battles',              match: 'wdt:P31/wdt:P279* wd:Q178561',  dates: ['P585', 'P580'], minLinks: 25 },
  { id: 'siege',        label: 'Sieges',               match: 'wdt:P31/wdt:P279* wd:Q188055',  dates: ['P585', 'P580'], minLinks: 18 },
  { id: 'war',          label: 'Wars',                 match: 'wdt:P31/wdt:P279* wd:Q198',     dates: ['P580'],         minLinks: 15 },
  { id: 'treaty',       label: 'Treaties',             match: 'wdt:P31/wdt:P279* wd:Q131569',  dates: ['P585', 'P571'], minLinks: 8 },
  { id: 'revolution',   label: 'Revolutions & revolts',match: 'wdt:P31/wdt:P279* wd:Q10931',   dates: ['P580', 'P585'], minLinks: 10 },
  { id: 'assassination',label: 'Assassinations',       match: 'wdt:P31 wd:Q3882219',           dates: ['P585'],         minLinks: 10 },
  { id: 'massacre',     label: 'Massacres',            match: 'wdt:P31 wd:Q3199915',           dates: ['P585', 'P580'], minLinks: 15 },
  { id: 'earthquake',   label: 'Earthquakes',          match: 'wdt:P31/wdt:P279* wd:Q7944',    dates: ['P585'],         minLinks: 10 },
  { id: 'eruption',     label: 'Volcanic eruptions',   match: 'wdt:P31/wdt:P279* wd:Q7692360', dates: ['P585', 'P580'], minLinks: 5 },
  { id: 'historical',   label: 'Historical events',    match: 'wdt:P31 wd:Q13418847',          dates: ['P585', 'P580'], minLinks: 10 },
  { id: 'city',         label: 'City foundings',       match: 'wdt:P31 wd:Q515',               dates: ['P571'],         minLinks: 60 },
  { id: 'heritage',     label: 'World Heritage sites', match: 'wdt:P1435 wd:Q9259',            dates: ['P571'],         minLinks: 20 },
  { id: 'archaeology',  label: 'Archaeological sites', match: 'wdt:P31 wd:Q839954',            dates: ['P571'],         minLinks: 15 },
  // Added to fill the ancient eras and non-European regions.
  { id: 'state',        label: 'States & empires founded', match: 'wdt:P31/wdt:P279* wd:Q3024240', dates: ['P571'],     minLinks: 20 },
  { id: 'ancientcity',  label: 'Ancient cities',       match: 'wdt:P31 wd:Q15661340',          dates: ['P571'],         minLinks: 10 },
  // Added after the summary spike showed these were missing entirely.
  // Many have no coordinates; the build keeps those only if data/curation.json places them.
  { id: 'pandemic',     label: 'Pandemics',            match: 'wdt:P31/wdt:P279* wd:Q12184',   dates: ['P580', 'P585'], minLinks: 15, coordOptional: true },
  { id: 'genocide',     label: 'Genocides',            match: 'wdt:P31/wdt:P279* wd:Q41397',   dates: ['P580', 'P585'], minLinks: 15, coordOptional: true },
  { id: 'invasion',     label: 'Invasions',            match: 'wdt:P31/wdt:P279* wd:Q467011',  dates: ['P580', 'P585'], minLinks: 15, coordOptional: true },
  { id: 'conquest',     label: 'Conquests',            match: 'wdt:P31/wdt:P279* wd:Q1361229', dates: ['P580', 'P585'], minLinks: 15, coordOptional: true },
  // Hand-picked items from data/curation.json ("include"), whatever their class.
  { id: 'include',      label: 'Hand-picked',          include: true,                          dates: ['P580', 'P585', 'P571'], minLinks: 0, coordOptional: true },
];

async function includedIds() {
  const { include } = JSON.parse(await readFile(CURATION, 'utf8'));
  return Object.keys(include ?? {});
}

function buildQuery({ match, ids, dates, minLinks, coordOptional }) {
  const datePairs = dates.map((p) => `(p:${p} psv:${p})`).join(' ');
  const items = ids ? `VALUES ?item { ${ids.map((id) => `wd:${id}`).join(' ')} }` : `?item ${match} .`;
  const coordFilter = coordOptional
    ? 'FILTER(!BOUND(?coord) || STRSTARTS(STR(?coord), "Point("))'
    : 'FILTER(BOUND(?coord) && STRSTARTS(STR(?coord), "Point("))';
  return `
SELECT ?item ?itemLabel ?itemDescription ?date ?precision ?end ?partOf ?coord ?links ?image ?article WHERE {
  ${items}
  ?item wikibase:sitelinks ?links .
  FILTER(?links >= ${minLinks})
  VALUES (?p ?psv) { ${datePairs} }
  ?item ?p ?st . ?st ?psv ?tv .
  ?tv wikibase:timeValue ?date ; wikibase:timePrecision ?precision .
  OPTIONAL { ?item wdt:P582|wdt:P576 ?end }   # end time / dissolved: makes long events possible
  OPTIONAL { ?item wdt:P361 ?partOf }         # e.g. a battle that is part of a war
  OPTIONAL { ?item wdt:P625 ?c1 }
  OPTIONAL { ?item wdt:P276/wdt:P625 ?c2 }
  OPTIONAL { ?item wdt:P36/wdt:P625 ?c3 }   # states/empires: use the capital's location
  BIND(COALESCE(?c1, ?c2, ?c3) AS ?coord)
  ${coordFilter}
  OPTIONAL { ?item wdt:P18 ?image }
  OPTIONAL { ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}`;
}

async function runQuery(query, attempt = 1) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/sparql-results+json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ query }),
  });
  if ((res.status === 429 || res.status >= 500) && attempt < 3) {
    const wait = Number(res.headers.get('retry-after') || 10) * 1000;
    console.warn(`  HTTP ${res.status}, retrying in ${wait / 1000}s…`);
    await new Promise((r) => setTimeout(r, wait));
    return runQuery(query, attempt + 1);
  }
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`);
  }
  return res.json();
}

function parseRow(b) {
  // Earth coordinates as "Point(lon lat)"; missing for some coordOptional categories.
  const [lon, lat] = b.coord ? b.coord.value.replace(/^Point\(|\)$/g, '').split(' ').map(Number) : [null, null];
  // WDQS exports dates as XSD 1.1, i.e. astronomical years (1 BCE = 0, 2 BCE = -1).
  const m = b.date.value.match(/^(-?\d+)-/);
  const e = b.end?.value.match(/^(-?\d+)-/); // "unknown value" ends come back as blank nodes → null
  return {
    id: b.item.value.split('/').pop(),
    title: b.itemLabel?.value,
    description: b.itemDescription?.value ?? null,
    year: m ? Number(m[1]) : null,
    end: e ? Number(e[1]) : null,
    partOf: b.partOf?.value.split('/').pop() ?? null,
    precision: Number(b.precision.value), // 11 day, 10 month, 9 year, 8 decade, 7 century, 6 millennium
    lat,
    lon,
    links: Number(b.links.value),
    image: b.image?.value ?? null,
    wikipedia: b.article?.value ?? null,
  };
}

async function main() {
  const wanted = process.argv.slice(2);
  const cats = wanted.length ? CATEGORIES.filter((c) => wanted.includes(c.id)) : CATEGORIES;
  await mkdir(OUT_DIR, { recursive: true });

  for (const cat of cats) {
    const t0 = Date.now();
    process.stdout.write(`${cat.id.padEnd(14)} `);
    try {
      const ids = cat.include ? await includedIds() : null;
      const json = await runQuery(buildQuery({ ...cat, ids }));
      const rows = json.results.bindings.map(parseRow).filter((r) => r.year !== null);
      await writeFile(new URL(`${cat.id}.json`, OUT_DIR), JSON.stringify({ category: cat, fetchedAt: new Date().toISOString(), rows }, null, 1));
      const unique = new Set(rows.map((r) => r.id));
      console.log(`${String(unique.size).padStart(5)} items (${rows.length} rows) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    } catch (err) {
      console.log(`FAILED after ${((Date.now() - t0) / 1000).toFixed(1)}s — ${err.message.split('\n')[0]}`);
    }
    await new Promise((r) => setTimeout(r, 1500)); // be polite to the public endpoint
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
