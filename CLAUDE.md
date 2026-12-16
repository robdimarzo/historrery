# Hist·orrery

Product name: **Historrery** (history + orrery); wordmark "Hist·orrery". The folder and package are `historrery`. `historia` is the old working title and remains only as the custom element prefix (`historia-*`).

Visual explorer of milestones across ~10,000 years of human history: an SVG world map with event bubbles and a large, scrubbable, time-compressed timeline.

**Read `spec.md` first.** Decision history and rationale are in `docs/interview-notes.md`.

## Current phase
Prototype: map + compressed timeline + play + detail shelf, plus long events (spans with lifetime rings) and a **historical territories layer** from Cliopatria (spike). v1 is a proof of concept for the **feel** of scrubbing through time. Don't build connections, curation or mobile layouts yet (see spec §3). Data findings: `docs/data-spike.md`, `docs/territories.md`.

## Run
- `npm run dev`: Vite dev server on http://localhost:5173
- `npm run data:fetch`: re-query Wikidata into `data/raw/` (takes ~5 min; be polite to the endpoint)
- `npm run data:build`: rebuild `public/data/events.json` and print the coverage report
- `npm run data:details`: fetch shelf details for every event in `events.json` (Wikipedia intros, plus Wikidata connections, participants, deaths) into `data/cache/event-details.json` (only what's missing; `--refresh` for all). Run `data:build` again afterwards to write `public/data/details/<shard>.json`
- `npm run data:territories`: rebuild `public/data/territories.json` from `data/cliopatria/cliopatria.geojson` (download + unzip from the Cliopatria GitHub repo first; git-ignored)

## Data attribution
All source credits live on `about.html` → "Where the data comes from" (decided 2026-12-16: the on-map credit line was removed; the site header links to About). Keep that section complete when adding a source: what we take, what we change, license and link.
Cliopatria is **CC BY 4.0**: About must keep the credit (Seshat Global History Databank, link, license, what we changed) and the paper citation (Bennett et al. 2025).
Wikipedia intros in the shelf are **CC BY-SA 4.0**: keep the "From Wikipedia, CC BY-SA 4.0" credit under them. Wikidata is CC0.

## Parked: remind the user
Bring these up when the current work wraps up or when talking about sharing/deploying:
- **Unfinished "long and wide events" suggestions** (from 2026-12-03; the user wants to revisit all of them):
  - **Wars as soft areas** drawn around their battles. Battles link to wars via `partOf` (Wikidata P361), already in `events.json` (1,893 events have it).
  - ~~Borderless cultures as soft, feathered circles~~ **Tried and dropped** (2026-12-03): radial-gradient glows with names, swelling over their lifetime. The user did not want them; cultures stay normal long-event bubbles (kind "Cultures"). Do not re-propose.
  - ~~Targeted Wikidata queries~~ Done 2026-12-03: region-aware notability bars (`coreLinks` for Europe/Middle East, `minLinks` elsewhere), dynasties, cultures, and a per-region display cap (`--history-region-cap`). See `docs/data-spike.md` → "Regional coverage pass". Cultures are now events (kind "Cultures").
  - **Movement** (migrations, campaigns, trade routes) belongs to the later *connections* feature.
  - Done already: long events (fade/growth, timeline bar; the lifetime ring was tried and removed at the user's request), territories, rank by region, per-region slots.
- **Loading/startup experience** (parked 2026-12-03). Measured: ~41 KB app + 453 KB events + 519 KB territories (gzip); <1 s on normal connections, ~3.5–5.5 s on slow 4G. Ideas discussed: show bubbles without waiting for territories (`Promise.all` in `main.js` blocks on both), lazy-load event details (summary/image/links) for the shelf, split data by era. The user wants to design a *nice* startup experience around this, not just optimize.
- **Agent ideas** (parked 2026-12-12; the user liked these and wants to return to them): a read-only **data auditor** that samples events by region/era and proposes `curation.json` fixes (wrong dates, misplaced coordinates, duplicates, odd kinds); a **historian reviewer** that fact-checks generated summaries and cause → effect threads (pairs with the summary feature); a **performance checker** that scrubs the timeline in a browser and measures frame times and load size (pairs with the startup work). Also still open from that list: a `curate` skill, a `spike-writeup` skill, and hooks for dependency changes and license credits.
- **URLs and extra pages** (discussed and parked 2026-12-14). Three levels: (1) URL mirrors state: select = `pushState`, time = throttled `replaceState`, store the year not `t`, query/hash to avoid host rewrites; `T<index>` territory ids aren't stable for links. (2) About page as a separate `about.html` (Vite multi-page) or an overlay; never re-create the map on navigation. (3) Pre-rendered page per milestone for SEO/link previews → Astro. Suggested doing (1) when sharing comes up.
- **About page and picture credits** (parked 2026-12-16; the user has more in mind for both). `about.html` has the orrery story (workshop it further), a table of contents and full data sources; the "To write" boxes (`.about__todo`) are still open: how to read the map, known biases and date conventions, error reporting/contact, code license, inspirations, privacy, accessibility, how to cite. Pronunciation settled: "hist-or-uh-ree". Open questions: 10,000 vs 12,000 years (`index.html` meta), Wright painting date (c. 1766 vs Commons' c. 1768). Shelf pictures (Wikidata P18 → Commons) have no per-image credit; idea: fetch author/license from the Commons API in `data:details` and show it under the picture.
- **"Summarize this moment" feature** (parked 2026-12-03, until the data is refined). AI summaries of what was going on in the world at the playhead, with threads (cause → effect) between events. Spike and findings: `docs/summary-spike.md`. Leaning: pre-generated at build time (no backend), ~70 stops along the compressed timeline (step 0.014, half-overlapping), outside knowledge allowed but links only to our own events. UI idea: live headline caption over the map that opens a summary mode in the shelf; arcs for threads later.


## Decisions
- **Five kinds** (2026-12-03), in legend order: Civilization (states, empires, dynasties, archaeological cultures, non-peace treaties), Conflict (incl. peace treaties), Culture & ideas (monuments, i.e. places dated by construction; movements; plus a hand-picked canon of religions, inventions/discoveries, written works and transformations), Settlements (places dated by founding), Disasters (incl. famines, floods, fires). Religions and inventions are not kinds of their own. `build-events.mjs` sets each event's `kind` (color) and `type` (the shelf chip, e.g. "Peace treaty", "Monument") via `CATEGORY_ORDER`; `curation.json` can override both. Protected areas (parks) are dropped unless hand-picked. The canon lives in `curation.json` → `include` as objects (category, year, place, title, why): Wikidata's own classes for these are too noisy (P575 "discovered" covers continents and elements; literary works are mostly modern novels). Points, except transformations (spans). Also in Culture & ideas: universities (all up to 1800, later only ≥70 links), libraries, museums and sculptures from Wikidata, and hand-picked paintings (the painting class times out on WDQS). Museums, libraries and sculptures whose Wikidata class is a building (palace, cathedral, gate) count as Monuments. Artworks are placed where they were made, not where they are held.
- **Extra bars** (2026-12-04, `build-events.mjs`): a battle or siege inside a war on the map needs 40/25 links (Europe+Middle East/elsewhere); monuments need 30/15. Heritage and archaeology places are sorted by Wikidata class (`classes: true` in the fetch): temples, castles, walls → Monument; tells, poleis → Settlements; unclear → Settlements.
- **Territories stay** (2026-12-03), behind a map view switch: Events / Both / Territories (`.map--view-events` / `--view-both` / `--view-territories` on `<historia-map class="map">`, default Both, remembered per browser in `localStorage`). Hidden layers skip their DOM work.

## Performance notes
- Bubbles and territories live in two stacked SVGs (`.map__layer--base`, `.map__layer--bubbles`).
- Territory redraws are throttled (`--territory-update-ms`); `.map--moving` disables territory fade-ins while time moves. Animating opacity on many SVG shapes repaints the whole layer every frame.

## Code map
- `src/time-scale.js`: year ↔ t (0–1) compression, ticks, eras. Single source of truth for the time axis.
- `src/store.js`: shared state (`t`, `playing`, `speed`, `selectedId`, `hoveredId`); `EventTarget` 'change' events.
- `src/events.js`: loading, kind labels (`KINDS`), spans (`isSpan`, `tEnd`), windowed queries with span share + per-region reserve.
- `src/projection.js`: the one map projection, shared with `scripts/build-territories.mjs` (territories are pre-projected to SVG paths).
- `src/details.js`: lazy shelf details, sharded by Q-id (`shardOf`), shared with `build-events.mjs`.
- `src/territories.js`: loads territories; every polity is selectable. Polities whose Wikidata ID matches an event select that event; the rest get an event-shaped entry with id `T<index>` (`isTerritory: true`) used by the shelf and timeline span bar (not by bubbles or "Meanwhile").
- `src/regions.js`: rough lat/lon → region, shared by build scripts and the browser.
- `data/curation.json`: hand corrections on top of Wikidata (drops, dates, positions, hand-picked items), each with a `why`. Applied by `build-events.mjs`; tracked in git.
- `src/components/historia-*.js`: custom elements, **light DOM** (no shadow DOM) so global CSS styles everything.
- `src/styles/`: `@layer reset, tokens, base, components, utilities`. Behavior tunables (`--history-*`, `--territory-update-ms`) live in `tokens.css` and are read by JS via `cssNumber()`.

## How we work
- The user is a strong CSS / design engineer and will hands-on refine the visuals. Keep all styling in CSS files (custom-property tokens, `@layer`), never inline styles or CSS-in-JS. Expose tunable values (timings, sizes, colors) as custom properties.
- Claude builds structure, data pipeline, interaction and animation logic.
- Work in small, verifiable steps. Ask before adding any dependency.
- **Class names follow BEM** (decided 2026-12-12; the user's preference, for a DOM that reads clean): `.block`, `.block__element`, `.block--modifier`, `.block__element--modifier`. Lowercase, words joined with single hyphens (`.map__territory-label`).
  - **Blocks** are standalone components. A custom element carries its short block class on the host (`<historia-map class="map">`, `shelf`, `timeline`); smaller blocks can live inside another (`bubble`, `territory`, `tooltip`, `legend`, `view-switch`, `chip`, `fact-list`, `meanwhile`, `readout`).
  - **Elements** belong to one block and are never nested in name: `.shelf__title`, not `.shelf__body__title`. If something inside an element has its own parts, make it a block.
  - **State is a modifier class**, set by JS: `.bubble--selected`, `.shelf--open`, `.map--moving`, `.map--view-events`. No `is-*` classes and no `data-*` attributes for state.
  - Not modifiers: `data-kind` / `data-hue` carry values that pick a color across several blocks; `data-id` / `data-p` are JS lookups; ARIA state (`aria-pressed`) and `[hidden]` stay as they are, so the visual and the accessible state can't drift apart.
  - Selectors are flat single classes (no nesting under the block, no tag-qualified classes). Exceptions: `.block--modifier .block__element`, pseudo-classes, and plain tags for prose inside a text element (`.map__credits a`).
  - Don't use a class purely as a JS hook when an element class already names the thing; query the BEM class.
- Claude tooling in `.claude/`: the `refresh-data` skill (data pipeline + coverage diff) and a PostToolUse hook (`hooks/check-inline-styles.mjs`) that rejects real CSS properties set from JS or `style=""` in `src/` (custom properties `--x` are allowed).

## Stack rules
- Native web, **no frontend framework**: vanilla custom elements, ES modules, modern CSS with progressive enhancement.
- Allowed libraries so far: `d3-geo` (projection only), Vite (dev server only). Polygon simplification is our own Douglas–Peucker in `build-territories.mjs` (no mapshaper).
- Data: static JSON built from Wikidata and Cliopatria by Node scripts. No backend.

## Framework revisit
Proactively suggest reconsidering when: hand-written DOM updates in UI-heavy parts get tedious (→ Lit for those components), we need routing / a page per milestone / SEO (→ SvelteKit or Astro), or shared state becomes hard to follow.
