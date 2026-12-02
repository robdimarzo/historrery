# Data spike — Wikidata (2026-12-02)

Full numbers: [`data/coverage-report.txt`](../data/coverage-report.txt). Re-run with `npm run data:fetch && npm run data:build`.

## What we pulled
15 SPARQL queries, one per category (battles, sieges, wars, treaties, revolutions, assassinations, massacres, earthquakes, eruptions, "historical events", city foundings, World Heritage sites, archaeological sites, states & empires, ancient cities). Each requires a date, Earth coordinates (own, via location P276, or via capital P36) and a minimum Wikipedia sitelink count.

**Result:** 5,321 events, 2.3 MB JSON (~440 KB gzipped). 100% have an English Wikipedia link and summary; ~68% have an image.

## What we learned
| Finding | Detail | How we handle it |
|---|---|---|
| **Europe-heavy** | ~45% of events are in Europe, ~16% Middle East; Africa, Oceania and Central Asia are thin | Accept for v1. Later: per-region quotas in the density cap, targeted queries, curation |
| **Thin deep past** | ~150 events before 1000 BCE (mostly sites and city foundings) | The compressed scale + adaptive window keeps the map from feeling empty. Later: archaeological cultures, inventions, curated entries |
| **Military bias** | First pass was ~50% battles/sieges/wars | Raised their notability bar (25 / 18 sitelinks); added states & empires and ancient cities |
| **Raw sitelinks favor modern cities** | London and Helsinki outrank World War II | Added `rank`: percentile *within its category*. Used for bubble size and the density cap |
| **Duplicates** | A city and its archaeological site (Jericho / Tell es-Sultan) | Merge city ↔ site pairs within 3 km and 50 years. Broader rules wrongly merged Rome's monuments |
| **"Founding" dates are noisy** | Vatican City = 1929, some cities use incorporation dates | Known issue; a curation target |
| **Fuzzy ancient dates** | ~5% have century or millennium precision | Stored as `datePrecision`; the shelf shows "c." for those |
| **Long events are points** | Wars and empires are placed at their start | Fine for v1; durations are an open question in the spec |

## Pipeline
- `scripts/fetch-wikidata.mjs` → `data/raw/<category>.json` (git-ignored; re-fetchable)
- `scripts/build-events.mjs` → merge, filter, dedupe, rank → `public/data/events.json` + coverage report
- Categories, thresholds and dedupe rules are all at the top of those two files.
