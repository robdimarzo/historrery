// Fetch candidate historical events from Wikidata (CC0) via SPARQL.
// Writes one raw JSON file per category into data/raw/.
//
// Usage: node scripts/fetch-wikidata.mjs [categoryId ...]
//   With no arguments, every category below is fetched.

import { mkdir, readFile, writeFile } from 'node:fs/promises';

const ENDPOINT = 'https://query.wikidata.org/sparql';
export const USER_AGENT = 'historrery-data-spike/0.1 (personal research prototype)';
const OUT_DIR = new URL('../data/raw/', import.meta.url);
const CURATION = new URL('../data/curation.json', import.meta.url);

// Each category: which items to match, which date property to read, and two
// Wikipedia sitelink bars (our rough notability filter). Wikipedia covers
// Europe and the Middle East far more densely, so:
//   coreLinks  bar for Europe and the Middle East (where data is plentiful)
//   minLinks   bar everywhere else; also the floor the query fetches with
// The build (scripts/build-events.mjs) applies the right bar per region.
// Without coreLinks, one bar (minLinks) applies everywhere.
export const CATEGORIES = [
  // Battles/sieges dominated the first pass (~40%), so their core bar is high.
  { id: 'battle',       label: 'Battles',              match: 'wdt:P31/wdt:P279* wd:Q178561',  dates: ['P585', 'P580'], coreLinks: 25, minLinks: 10 },
  { id: 'siege',        label: 'Sieges',               match: 'wdt:P31/wdt:P279* wd:Q188055',  dates: ['P585', 'P580'], coreLinks: 18, minLinks: 8 },
  { id: 'war',          label: 'Wars',                 match: 'wdt:P31/wdt:P279* wd:Q198',     dates: ['P580'],         coreLinks: 15, minLinks: 8 },
  // Peace treaties are also treaties; fetched separately so they can count as Conflict (how a war ends).
  { id: 'peacetreaty',  label: 'Peace treaties',       match: 'wdt:P31/wdt:P279* wd:Q625298',  dates: ['P585', 'P571'], coreLinks: 15, minLinks: 10 },
  { id: 'treaty',       label: 'Treaties',             match: 'wdt:P31/wdt:P279* wd:Q131569',  dates: ['P585', 'P571'], coreLinks: 30, minLinks: 20 },
  { id: 'revolution',   label: 'Revolutions & revolts',match: 'wdt:P31/wdt:P279* wd:Q10931',   dates: ['P580', 'P585'], coreLinks: 10, minLinks: 5 },
  { id: 'assassination',label: 'Assassinations',       match: 'wdt:P31 wd:Q3882219',           dates: ['P585'],         coreLinks: 10, minLinks: 6 },
  { id: 'massacre',     label: 'Massacres',            match: 'wdt:P31 wd:Q3199915',           dates: ['P585', 'P580'], coreLinks: 15, minLinks: 8 },
  { id: 'earthquake',   label: 'Earthquakes',          match: 'wdt:P31/wdt:P279* wd:Q7944',    dates: ['P585'],         minLinks: 10 },
  { id: 'eruption',     label: 'Volcanic eruptions',   match: 'wdt:P31/wdt:P279* wd:Q7692360', dates: ['P585', 'P580'], minLinks: 5 },
  { id: 'historical',   label: 'Historical events',    match: 'wdt:P31 wd:Q13418847',          dates: ['P585', 'P580'], coreLinks: 10, minLinks: 6 },
  // City "foundings" outside the core are often minor colonial-era towns, so the bar stays fairly high.
  { id: 'city',         label: 'City foundings',       match: 'wdt:P31 wd:Q515',               dates: ['P571'],         coreLinks: 60, minLinks: 40 },
  // Lower bars mostly add designation dates (e.g. "national park, 2021"), not events: one bar.
  // classes: also fetch each item's Wikidata classes (temple, tomb, tell, village…),
  // which the build uses to tell monuments from former settlements.
  { id: 'heritage',     label: 'World Heritage sites', match: 'wdt:P1435 wd:Q9259',            dates: ['P571'],         minLinks: 20, classes: true },
  { id: 'archaeology',  label: 'Archaeological sites', match: 'wdt:P31 wd:Q839954',            dates: ['P571'],         coreLinks: 15, minLinks: 8, classes: true },
  // Added to fill the ancient eras and non-European regions.
  { id: 'state',        label: 'States & empires founded', match: 'wdt:P31/wdt:P279* wd:Q3024240', dates: ['P571'],     coreLinks: 35, minLinks: 15 },
  { id: 'ancientcity',  label: 'Ancient cities',       match: 'wdt:P31 wd:Q15661340',          dates: ['P571'],         coreLinks: 10, minLinks: 5 },
  // Regional coverage pass (2026-12-03). Dynasties often lack their own
  // coordinates; fall back to their country's (rough, but the right region).
  { id: 'dynasty',      label: 'Dynasties',            match: 'wdt:P31/wdt:P279* wd:Q164950',  dates: ['P571', 'P580'], coreLinks: 12, minLinks: 8, countryFallback: true },
  { id: 'culture',      label: 'Archaeological cultures & civilizations', match: 'wdt:P31/wdt:P279* wd:Q465299', dates: ['P580', 'P571'], coreLinks: 8, minLinks: 5 },
  // Added after the summary spike showed these were missing entirely.
  // Many have no coordinates; the build keeps those only if data/curation.json places them.
  { id: 'pandemic',     label: 'Pandemics',            match: 'wdt:P31/wdt:P279* wd:Q12184',   dates: ['P580', 'P585'], minLinks: 15, coordOptional: true },
  { id: 'genocide',     label: 'Genocides',            match: 'wdt:P31/wdt:P279* wd:Q41397',   dates: ['P580', 'P585'], minLinks: 15, coordOptional: true },
  { id: 'invasion',     label: 'Invasions',            match: 'wdt:P31/wdt:P279* wd:Q467011',  dates: ['P580', 'P585'], minLinks: 15, coordOptional: true },
  { id: 'conquest',     label: 'Conquests',            match: 'wdt:P31/wdt:P279* wd:Q1361229', dates: ['P580', 'P585'], minLinks: 15, coordOptional: true },
  // Disasters beyond earthquakes and eruptions (2026-12-03). "Conflagration" also
  // catches arson attacks and riots; data/curation.json drops those.
  { id: 'famine',       label: 'Famines',              match: 'wdt:P31/wdt:P279* wd:Q168247',  dates: ['P580', 'P585'], minLinks: 15, countryFallback: true },
  { id: 'flood',        label: 'Floods',               match: 'wdt:P31/wdt:P279* wd:Q8068',    dates: ['P585', 'P580'], coreLinks: 25, minLinks: 18, countryFallback: true },
  { id: 'fire',         label: 'Fires',                match: 'wdt:P31/wdt:P279* wd:Q168983',  dates: ['P585', 'P580'], coreLinks: 25, minLinks: 18, countryFallback: true },
  // Culture & ideas beyond monuments (2026-12-04). Paintings are hand-picked in
  // curation.json: the class has ~1M items and the query times out. Universities: only historic
  // foundings (modern ones flood the sitelink counts). Museums and libraries get
  // classes too, to tell a museum from a palace or cathedral that houses one.
  { id: 'university',   label: 'Universities',         match: 'wdt:P31/wdt:P279* wd:Q3918',    dates: ['P571'],         coreLinks: 50, minLinks: 30, maxYear: 1900 },
  { id: 'library',      label: 'Libraries',            match: 'wdt:P31/wdt:P279* wd:Q7075',    dates: ['P571'],         coreLinks: 40, minLinks: 30, classes: true },
  { id: 'museum',       label: 'Museums',              match: 'wdt:P31/wdt:P279* wd:Q33506',   dates: ['P571'],         coreLinks: 60, minLinks: 40, classes: true },
  { id: 'sculpture',    label: 'Sculptures',           match: 'wdt:P31/wdt:P279* wd:Q860861',  dates: ['P571'],         coreLinks: 40, minLinks: 30, madeAt: true, classes: true },
  // Hand-picked items from data/curation.json ("include"), whatever their class.
  // Many (religions, inventions, written works) have no usable date or place in
  // Wikidata; curation.json supplies them, so the date is optional here.
  { id: 'include',      label: 'Hand-picked',          include: true,                          dates: ['P580', 'P585', 'P571', 'P575', 'P577'], minLinks: 0, coordOptional: true, dateOptional: true },
];

async function includedIds() {
  const { include } = JSON.parse(await readFile(CURATION, 'utf8'));
  return Object.keys(include ?? {}).filter((k) => /^Q\d+$/.test(k)); // skip "_comment" keys
}

function buildQuery({ match, ids, dates, minLinks, coordOptional, countryFallback, dateOptional, madeAt, maxYear }) {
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
  ${dateOptional ? 'OPTIONAL {' : ''}
  VALUES (?p ?psv) { ${datePairs} }
  ?item ?p ?st . ?st ?psv ?tv .
  ?st wikibase:rank ?rank . FILTER(?rank != wikibase:DeprecatedRank)   # skip dates Wikidata marks as wrong
  ?tv wikibase:timeValue ?date ; wikibase:timePrecision ?precision .
  ${maxYear ? `FILTER(YEAR(?date) <= ${maxYear})` : ''}
  ${dateOptional ? '}' : ''}
  OPTIONAL { ?item wdt:P582|wdt:P576 ?end }   # end time / dissolved: makes long events possible
  OPTIONAL { ?item wdt:P361 ?partOf }         # e.g. a battle that is part of a war
  ${madeAt ? 'OPTIONAL { ?item wdt:P1071/wdt:P625 ?c0 }   # artworks: where it was made, not where it hangs' : ''}
  OPTIONAL { ?item wdt:P625 ?c1 }
  OPTIONAL { ?item wdt:P276/wdt:P625 ?c2 }
  OPTIONAL { ?item wdt:P36/wdt:P625 ?c3 }   # states/empires: use the capital's location
  ${countryFallback ? 'OPTIONAL { ?item wdt:P17/wdt:P625 ?c4 }   # last resort: the country it belongs to' : ''}
  BIND(COALESCE(${madeAt ? '?c0, ' : ''}?c1, ?c2, ?c3${countryFallback ? ', ?c4' : ''}) AS ?coord)
  ${coordFilter}
  OPTIONAL { ?item wdt:P18 ?image }
  OPTIONAL { ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}`;
}

export async function runQuery(query, attempt = 1) {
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
  const m = b.date?.value.match(/^(-?\d+)-/);
  const e = b.end?.value.match(/^(-?\d+)-/); // "unknown value" ends come back as blank nodes → null
  return {
    id: b.item.value.split('/').pop(),
    title: b.itemLabel?.value,
    description: b.itemDescription?.value ?? null,
    year: m ? Number(m[1]) : null,
    end: e ? Number(e[1]) : null,
    partOf: b.partOf?.value.split('/').pop() ?? null,
    precision: b.precision ? Number(b.precision.value) : null, // 11 day, 10 month, 9 year, 8 decade, 7 century, 6 millennium
    lat,
    lon,
    links: Number(b.links.value),
    image: b.image?.value ?? null,
    wikipedia: b.article?.value ?? null,
  };
}

/** English labels of each item's classes (P31), e.g. ["temple", "archaeological site"]. */
async function fetchClasses(ids) {
  const out = {};
  for (let i = 0; i < ids.length; i += 300) {
    const batch = ids.slice(i, i + 300);
    const json = await runQuery(`
SELECT ?item ?classLabel WHERE {
  VALUES ?item { ${batch.map((id) => `wd:${id}`).join(' ')} }
  ?item wdt:P31 ?class .
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}`);
    for (const b of json.results.bindings) (out[b.item.value.split('/').pop()] ??= []).push(b.classLabel.value);
    await new Promise((r) => setTimeout(r, 1000));
  }
  return out;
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
      // Hand-picked rows may lack a date: curation.json supplies it.
      const rows = json.results.bindings.map(parseRow).filter((r) => r.year !== null || cat.include);
      if (cat.classes) {
        const classes = await fetchClasses([...new Set(rows.map((r) => r.id))]);
        for (const r of rows) r.classes = classes[r.id] ?? [];
      }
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
