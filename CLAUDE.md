# Hist·orrery

Product name: **Historrery** (history + orrery); wordmark "Hist·orrery". The folder and package are `historrery`. `historia` is the old working title and remains only as the custom element prefix (`historia-*`).

Visual explorer of milestones across ~10,000 years of human history: an SVG world map with event bubbles and a large, scrubbable, time-compressed timeline.

**Read `spec.md` first.** Decision history and rationale are in `docs/interview-notes.md`.

## Current phase
First prototype built (map + compressed timeline + play + detail shelf). v1 is a proof of concept for the **feel** of scrubbing through time. Don't build connections, curation, historical borders or mobile layouts yet (see spec §3). Data findings: `docs/data-spike.md`.

## Run
- `npm run dev`: Vite dev server on http://localhost:5173
- `npm run data:fetch`: re-query Wikidata into `data/raw/` (takes ~5 min; be polite to the endpoint)
- `npm run data:build`: rebuild `public/data/events.json` and print the coverage report

## Code map
- `src/time-scale.js`: year ↔ t (0–1) compression, ticks, eras. Single source of truth for the time axis.
- `src/store.js`: shared state (`t`, `playing`, `speed`, `selectedId`, `hoveredId`); `EventTarget` 'change' events.
- `src/events.js`: loading, kinds, windowed queries.
- `src/components/historia-*.js`: custom elements, **light DOM** (no shadow DOM) so global CSS styles everything.
- `src/styles/`: `@layer reset, tokens, base, components, utilities`. Behavior tunables (`--history-window`, `--history-max-bubbles`, `--history-play-rate`) live in `tokens.css` and are read by JS.

## How we work
- The user is a strong CSS / design engineer and will hands-on refine the visuals. Keep all styling in CSS files (custom-property tokens, `@layer`), never inline styles or CSS-in-JS. Expose tunable values (timings, sizes, colors) as custom properties.
- Claude builds structure, data pipeline, interaction and animation logic.
- Work in small, verifiable steps. Ask before adding any dependency.

## Stack rules
- Native web, **no frontend framework**: vanilla custom elements, ES modules, modern CSS with progressive enhancement.
- Allowed libraries so far: `d3-geo` (projection only), Vite (dev server only).
- Data: static JSON built from Wikidata by a Node script. No backend.

## Framework revisit
Proactively suggest reconsidering when: hand-written DOM updates in UI-heavy parts get tedious (→ Lit for those components), we need routing / a page per milestone / SEO (→ SvelteKit or Astro), or shared state becomes hard to follow.
