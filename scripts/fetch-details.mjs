// Fetch extra details for every event in public/data/events.json, for the
// detail shelf. Run after `npm run data:build`, then build again.
//
//   Wikidata (CC0):            connections (cause, effect, follows, part of a
//                              conflict…), participants, deaths and casualties
//   English Wikipedia (CC BY-SA 4.0): the article's intro, as plain text
//
// Results are cached in data/cache/event-details.json; only events that are
// not in the cache yet are fetched. Pass --refresh to fetch everything again.
//
// Usage: node scripts/fetch-details.mjs [--refresh] [--only wikidata|wikipedia]

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { runQuery, USER_AGENT } from './fetch-wikidata.mjs';

const EVENTS = new URL('../public/data/events.json', import.meta.url);
export const DETAILS_CACHE = new URL('../data/cache/event-details.json', import.meta.url);
const WIKIPEDIA_API = 'https://en.wikipedia.org/w/api.php';

// Wikidata properties that link one item to another. Key → property.
export const RELATIONS = {
  cause: 'P828',          // has cause
  immediateCause: 'P1478',// has immediate cause
  effect: 'P1542',        // has effect
  follows: 'P155',
  followedBy: 'P156',
  replaces: 'P1365',
  replacedBy: 'P1366',
  conflict: 'P607',       // e.g. a battle → its war
  partOf: 'P361',
  hasPart: 'P527',        // e.g. a war → its battles
  significantEvent: 'P793',
  participant: 'P710',    // states, armies, people
};

// Counts of people, often given as a range (lower/upper bound) and sometimes
// per side (qualifier P518 "applies to part").
const QUANTITIES = { deaths: 'P1120', casualties: 'P1590' };

const WIKIDATA_BATCH = 200;
const WIKIPEDIA_BATCH = 20; // the API's limit for intro extracts
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const qid = (uri) => uri.split('/').pop();

function relationsQuery(ids) {
  const pairs = Object.entries(RELATIONS).map(([k, p]) => `("${k}" wdt:${p})`).join(' ');
  return `
SELECT ?item ?key ?value ?valueLabel WHERE {
  VALUES ?item { ${ids.map((id) => `wd:${id}`).join(' ')} }
  VALUES (?key ?prop) { ${pairs} }
  ?item ?prop ?value .
  FILTER(isIRI(?value) && STRSTARTS(STR(?value), "http://www.wikidata.org/entity/Q"))
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}`;
}

function quantitiesQuery(ids) {
  const triples = Object.entries(QUANTITIES).map(([k, p]) => `("${k}" p:${p} psv:${p})`).join(' ');
  return `
SELECT ?item ?key ?amount ?lower ?upper ?part ?partLabel WHERE {
  VALUES ?item { ${ids.map((id) => `wd:${id}`).join(' ')} }
  VALUES (?key ?p ?psv) { ${triples} }
  ?item ?p ?st .
  ?st wikibase:rank ?rank . FILTER(?rank != wikibase:DeprecatedRank)
  ?st ?psv ?v . ?v wikibase:quantityAmount ?amount .
  OPTIONAL { ?v wikibase:quantityLowerBound ?lower }
  OPTIONAL { ?v wikibase:quantityUpperBound ?upper }
  OPTIONAL { ?st pq:P518 ?part }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}`;
}

async function fetchWikidata(ids, cache) {
  for (let i = 0; i < ids.length; i += WIKIDATA_BATCH) {
    const batch = ids.slice(i, i + WIKIDATA_BATCH);
    const [rel, qty] = [await runQuery(relationsQuery(batch)), await runQuery(quantitiesQuery(batch))];
    for (const id of batch) Object.assign((cache[id] ??= {}), { rel: {}, counts: {}, wikidataAt: new Date().toISOString() });
    for (const b of rel.results.bindings) {
      const list = (cache[qid(b.item.value)].rel[b.key.value] ??= []);
      const id = qid(b.value.value);
      if (!list.some((x) => x.id === id)) list.push({ id, label: b.valueLabel?.value ?? id });
    }
    for (const b of qty.results.bindings) {
      const n = (x) => (x ? Number(x.value) : null);
      (cache[qid(b.item.value)].counts[b.key.value] ??= []).push({
        amount: n(b.amount), lower: n(b.lower), upper: n(b.upper),
        part: b.partLabel?.value ?? null,
      });
    }
    process.stdout.write(`  wikidata ${Math.min(i + WIKIDATA_BATCH, ids.length)}/${ids.length}\r`);
    await pause(1000); // be polite to the public endpoint
  }
  console.log();
}

// Wikipedia rate-limits bursts (HTTP 429): wait as long as it asks, and back off.
async function getWikipedia(params, attempt = 1) {
  const res = await fetch(`${WIKIPEDIA_API}?${params}`, { headers: { 'User-Agent': USER_AGENT } });
  if ((res.status === 429 || res.status >= 500) && attempt <= 6) {
    const wait = Math.max(Number(res.headers.get('retry-after')) || 0, 15 * attempt) * 1000;
    process.stdout.write(`\n  HTTP ${res.status}, waiting ${wait / 1000}s…\n`);
    await pause(wait);
    return getWikipedia(params, attempt + 1);
  }
  if (!res.ok) throw new Error(`Wikipedia HTTP ${res.status}`);
  return res.json();
}

async function fetchWikipedia(events, cache, save) {
  for (let i = 0; i < events.length; i += WIKIPEDIA_BATCH) {
    const batch = events.slice(i, i + WIKIPEDIA_BATCH);
    // Article URL → title, and back again after the API normalizes and follows redirects.
    const titleOf = new Map(batch.map((e) => [decodeURIComponent(e.source.wikipedia.split('/wiki/')[1]).replace(/_/g, ' '), e.id]));
    const params = new URLSearchParams({
      action: 'query', format: 'json', formatversion: '2', redirects: '1',
      prop: 'extracts', exintro: '1', explaintext: '1', exlimit: String(WIKIPEDIA_BATCH),
      titles: [...titleOf.keys()].join('|'),
    });
    const { query } = await getWikipedia(params);
    const forward = new Map();
    for (const { from, to } of [...(query.normalized ?? []), ...(query.redirects ?? [])]) forward.set(from, to);
    const resolve = (t) => { for (let n = 0; forward.has(t) && n < 5; n++) t = forward.get(t); return t; };
    const byTitle = new Map((query.pages ?? []).map((p) => [p.title, p]));
    for (const [title, id] of titleOf) {
      const page = byTitle.get(resolve(title));
      Object.assign((cache[id] ??= {}), { intro: page?.extract?.trim() || null, wikipediaAt: new Date().toISOString() });
    }
    process.stdout.write(`  wikipedia ${Math.min(i + WIKIPEDIA_BATCH, events.length)}/${events.length}\r`);
    if ((i / WIKIPEDIA_BATCH) % 20 === 19) await save(); // keep progress if stopped
    await pause(1500);
  }
  console.log();
}

async function main() {
  const args = process.argv.slice(2);
  const refresh = args.includes('--refresh');
  const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
  const events = JSON.parse(await readFile(EVENTS, 'utf8')).filter((e) => /^Q\d+$/.test(e.id));
  let cache = {};
  try { cache = JSON.parse(await readFile(DETAILS_CACHE, 'utf8')); } catch {}
  const save = async () => {
    await mkdir(new URL('.', DETAILS_CACHE), { recursive: true });
    await writeFile(DETAILS_CACHE, JSON.stringify(cache));
  };

  if (only !== 'wikipedia') {
    const ids = events.map((e) => e.id).filter((id) => refresh || !cache[id]?.wikidataAt);
    console.log(`Wikidata details for ${ids.length} events`);
    await fetchWikidata(ids, cache);
    await save();
  }
  if (only !== 'wikidata') {
    const todo = events.filter((e) => e.source.wikipedia && (refresh || !cache[e.id]?.wikipediaAt));
    console.log(`Wikipedia intros for ${todo.length} events`);
    await fetchWikipedia(todo, cache, save);
    await save();
  }

  const all = events.map((e) => cache[e.id] ?? {});
  const has = (fn) => all.filter(fn).length;
  console.log(`\nIntro: ${has((d) => d.intro)}  Deaths/casualties: ${has((d) => d.counts?.deaths || d.counts?.casualties)}  Participants: ${has((d) => d.rel?.participant)}`);
  for (const k of Object.keys(RELATIONS)) console.log(`  ${k.padEnd(17)} ${has((d) => d.rel?.[k])}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
