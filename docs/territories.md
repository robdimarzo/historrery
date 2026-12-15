# Long events and territories (2026-12-03)

## Why
The user wanted (1) more variety outside Europe, (2) a way to show events that last a long time or cover a wide area, and (3) the rise and fall of peoples and civilizations.

## What we found
| Source | Fit |
|---|---|
| Wikidata states & empires | 1,553 with start, end and location; 57% outside Europe |
| Wikidata archaeological cultures / civilizations | ~170 with date ranges; good for before 3400 BCE (not used yet) |
| Wikidata ethnic groups / peoples | 884 groups, but only 5 with dates, not usable without curation |
| **Cliopatria** (Seshat Global History Databank, CC BY 4.0) | ~1,600 polities, 3400 BCE–2024 CE, territory polygons per time range, linked to Wikidata IDs. **Used.** |
| historical-basemaps (aourednik) | Snapshot years only; GPL-3.0. Not used. |

## What we built
**Long events (spans).** Events with an end year (P582 end time / P576 dissolved) lasting 3+ years:
- stay lit for their whole lifetime, fading in/out slowly (`--history-span-fade`, 2.5× the normal distance)
- are bigger the longer they lasted (`--duration`, `--span-size-boost`) and swell to full size mid-life, smaller at rise and fall (`sin(progress × 180°)`, `--span-swell`)
- show their lifetime as a bar on the timeline when hovered/selected
- (A lifetime ring around the bubble was tried and removed: too distracting.)
- take at most `--history-span-share` of the visible slots
- Cities/sites never become spans (their "end" is abandonment after millennia).

**Regional balance.**
- `rank` now averages the category percentile with the category-within-region percentile.
- The density cap first gives each region up to `--history-region-reserve` slots.

**Territories.**
- `scripts/build-territories.mjs` drops Cliopatria's RELATION overlays and simplifies polygons (Douglas–Peucker, 0.3°). It also removes slivers, fixes winding for d3's spherical math, and pre-projects to SVG paths with the shared projection.
- Output: 1,491 polities, 8,586 unique shapes, 3.0 MB (394 KB gzipped, relative coordinates since 2026-12-13; see "Zoom and level of detail").
- The map shows the snapshot valid for the current year, labels large territories, and fades new ones in when time settles.
- Hover shows the name and lifetime; the timeline shows its lifetime bar.
- **Every territory is clickable** (since 2026-12-03). Only 755 of 1,491 polities match one of our events by Wikidata ID; those open the event. The rest (e.g. Indus Valley Civilization, Early Dynastic Egypt) open a territory entry built from Cliopatria plus a Wikidata description/image fetched at build time (cached in `data/cache/`). 1,484 have a summary, 446 an image.
- The selected territory is outlined on the map.
- **Up to the present:** Cliopatria ends in 2024 (`dataEnd` in territories.json). Polities still existing then (173) keep their last known borders through today and show "– present". Update by downloading a newer Cliopatria release and running `npm run data:territories`.

## Zoom and level of detail (2026-12-13)
With map zoom (up to 8×) the 0.3° shapes looked rough: whole-unit coordinates made 8 px stair-steps, and neighbors showed gaps and slivers.
- **Measured** (headless Chromium, 1400×900, territories view): drawing cost is flat from 0.3° down to 0.04° (60 fps scrubbing at 1× and panning at 8×). **Download size is the limit:**

  | tolerance | decimals | gzip (absolute paths) |
  |---|---|---|
  | 0.3° | 0 | 574 KB |
  | 0.3° | 1 | 983 KB |
  | 0.15° | 1 | 2.9 MB |
  | 0.08° | 1 | 6.7 MB |
  | 0.04° | 1 | 8.9 MB |

  0.3° → 0.15° is the visible jump (neighbors meet, coasts reach the shore); below 0.15° the change is barely visible. Long straight inland borders are Cliopatria's own.
- **Relative path coordinates** (`m516.3 151.5.6.5z`) halve the gzip size of the paths.
- **Two files now:** `territories.json` (0.3°, whole units, 394 KB gzip, startup) and `territories-detail.json` (0.15°, 1 decimal, 1.2 MB gzip; its `rows` line up with the coarse file's row for row). The map fetches the detail file the first time someone zooms past `--map-territory-detail-zoom` and then uses it at every zoom.
- **Coasts:** territories are clipped to the land shape (`.map__territories { clip-path }`), so they end at the map's coastline. Land is 1:110m at startup and 1:50m (174 KB gzip) from `--map-land-50m-zoom`. 1:10m was tried and dropped: 830 KB gzip, a 5 MB path, and half the frame rate.

## Known issues / next
- **File size:** split territories (especially the detail file) by era and load lazily before shipping.
- **Clip limits:** where a Cliopatria shape stops short of the coast, a strip of bare land shows; clipping only trims. Territory on islands missing from the current land level is clipped away.
- **Small polities** (city-states, islands) below the size cutoff are dropped (~500 snapshots).
- **Coverage before 3400 BCE** and in the Americas, sub-Saharan Africa and Oceania is thin in Cliopatria; archaeological cultures from Wikidata could fill the deep past as soft, borderless areas.
- **Label collisions** in dense regions (Europe, India).
- **Wars as areas** (hull around their battles via P361 "part of") are not built yet; the data is now in `events.json` (`partOf`).
- **Borders are one interpretation**; nomadic and contested regions are simplified. Worth saying so in the UI.
