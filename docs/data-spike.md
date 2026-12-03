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
- `data/curation.json` holds hand corrections, each with a `why`: drops, dates, spans and positions (`fix`), plus items fetched by ID (`include`). The build prints which fixes it applied, which IDs no longer exist in the data, and notable items it dropped for lack of coordinates (add `lat`/`lon` in `fix` to place them).

## Data refinement (2026-12-03)
Findings from the summary spike ([summary-spike.md](summary-spike.md)), fixed:
- **Missing kinds of events:** new categories pandemic, genocide, invasion and conquest (about 130 events, e.g. Black Death, Armenian Genocide, Norman conquest of England, Mongol invasions of Japan). Pandemics count as "Natural events"; genocides, invasions and conquests as "Conflict". The Reformation and Counter-Reformation are hand-picked (`include`) as category `movement`.
- **Items without an English label** (Caral) now fall back to the English Wikipedia title.
- **Multi-location events** (no coordinate of their own, one row per location) took the first location: World War I sat in the Congo. They now use the medoid of their locations, and global wars are placed by hand.
- **Regions:** the North African coast and everything west of the Red Sea (Egypt, Sudan, Eritrea) now count as Africa; Cape Verde and the western Indian Ocean islands too; Turkmenistan/Uzbekistan as Central Asia. Africa went from 358 to 504 events.
- **Bad dates and umbrella spans:** Bamyan, Ivanovo, Meroë and Tamna corrected; "Persian Empire" (550 BCE–1979) and "Chinese Empire" dropped.

## Regional coverage pass (2026-12-03)

**Goal:** more of the world outside Europe and the Middle East, without lowering the bar everywhere.

**How:**
- **Region-aware notability bars.** Each category in `fetch-wikidata.mjs` has `coreLinks` (bar for Europe/Middle East) and `minLinks` (bar elsewhere, also the fetch floor). `build-events.mjs` applies the right bar after placing each event in a region. Hand-picked/curated items always pass.
- **New categories:** dynasties (positioned by capital, else by their country: rough but the right region) and archaeological cultures/civilizations (new "Cultures" kind). Cultures that began before 10,000 BCE but lasted into the timeline (Jōmon) start at its edge.
- **Region fixes:** Pacific islands across the date line count as Oceania (Samoa was "Americas"), Kamchatka as North Asia, Antarctica separately.
- **Display cap:** no region may take more than `--history-region-cap` (0.33) of the visible bubbles; leftover slots are filled without the cap so quiet eras stay full.

**Result:** 5,444 → 7,483 events. Europe 45% → 34% of the data. Americas 594 → 1,101, Africa 504 → 898, East Asia 354 → 681, South Asia 273 → 569, Southeast Asia 264 → 433, Oceania 70 → 149. On screen in busy eras (1300, 1700), Europe goes from ~48 to ~30 of 90 bubbles. `events.json` is now 3.7 MB (660 KB gzipped).

**Still thin:** ancient Americas, sub-Saharan Africa before 1000 CE, Oceania before European contact. Wikidata has little structured data there; this needs curation (`data/curation.json` "include").

**Skipped on purpose:** lower bars for World Heritage sites (mostly designation dates) and expeditions (Antarctic coordinates).
