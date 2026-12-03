# Hist·orrery — spec (v1 draft)

> Name: **Historrery** (history + orrery), wordmark **Hist·orrery**. Formerly "historia" (working title; still the custom element prefix). Source of decisions: [docs/interview-notes.md](docs/interview-notes.md).

## 1. Summary

Historrery is a visual way to explore milestones across recorded human history, roughly the last 10,000 years. A simple vector map of Earth shows bubbles where events happened. A large, scrubbable timeline moves through time, so you can see **what was happening in different parts of the world at the same moment** and how it changes and connects over time.

**Audience:** anyone with a curious mind who wants to learn how the world fits together.

## 2. Goal of v1

v1 is a **proof of concept for the feel**. It should answer one question:

> Is scrubbing through time and watching events appear across the map compelling on its own?

v1 does **not** try to prove data quality, connections between events or map accuracy. Those come after the feel is proven.

**Success looks like:** dragging the timeline (or pressing play) feels smooth, alive and makes you want to keep exploring. Showing it to someone makes them want to try it.

## 3. Scope

### In scope (v1)
- **World map:** a simple, stylized SVG map of Earth (present-day coastlines), with a **historical territories layer** from Cliopatria (added 2026-12-03 as a spike; see [docs/territories.md](docs/territories.md)).
- **Event bubbles:** one per milestone, placed at its approximate location.
- **Timeline scrubber:**
  - **Compressed time scale:** the deep past is squeezed, recent eras stretched.
  - **Axis labels that make the compression visible:** tick spacing changes by era, and the scale changes are clearly marked.
  - Drag to scrub; click to jump; keyboard support (arrow keys step through time).
- **Moving time window:** only events within a window around the scrubber position are shown, and they fade in and out as you move.
- **Play mode:** time advances on its own at a steady, adjustable pace.
- **Hover:** a lightweight tooltip with the event name and date.
- **Thin detail view:** clicking a bubble opens a shelf or panel with the title, date, place, short summary, image if available, and a link to Wikipedia/Wikidata.
- **Dataset:** a few hundred to a few thousand events from Wikidata, filtered for a date, coordinates and notability.

### Out of scope (v1), planned for later
- Connections between events (lines, arcs, "related milestones").
- Rich, templated categorizations on each milestone.
- Curated or hand-written content and editorial overrides (the data model leaves room for them).
- Place names that change over time; borders for polities smaller than the simplification cutoff.
- Mobile/touch-optimized layout (desktop-first, but nothing that blocks touch later).
- Search, filters by category or region, accounts, saving and sharing.
- A page per milestone, routing, SEO.

## 4. Core experience

1. The page opens on the map at a chosen starting moment (e.g. ~3000 BCE), with a few bubbles visible.
2. The user drags the timeline. Bubbles fade in as their moment approaches, are brightest at the scrubber's position, and fade out as time moves past.
3. The axis shows where you are and makes the compression clear (e.g. "1,000 years" per tick on the left, "10 years" per tick on the right).
4. The user presses **play** and watches history unfold across continents.
5. The user hovers a bubble to see what it is, then clicks it to open the detail shelf, and can keep scrubbing with the shelf open.

### Interaction ideas to prototype and compare
| Idea | Description | Default? |
|---|---|---|
| Adaptive window | Window width follows the compression (±500 yrs at 5000 BCE → ±5 yrs at 1900) | Yes |
| Distance fade | Opacity and size depend on distance from the scrubber's position | Yes |
| Afterglow | Faint ghost of passed events lingers briefly | Try |
| Density cap | At most N bubbles visible, ranked by importance score | Yes |
| Play mode | Auto-advance with speed control | Yes |

## 5. Data

**Source:** Wikidata (CC0), queried with SPARQL by a Node script at build time and written to static JSON. No backend.

**Selection criteria (initial, tune by eye):**
- Has a point in time or start date (P585 / P580).
- Has coordinates (P625), directly or through its location (P276 → P625).
- Is an instance of an event-like class (battle, treaty, founding, invention, disaster, etc.).
- Notability: a minimum Wikipedia sitelink count. The sitelink count also serves as the importance score.

**Event shape (v1):**
```json
{
  "id": "Q12345",
  "title": "Founding of Rome",
  "year": -753,
  "datePrecision": "year",
  "lat": 41.89,
  "lon": 12.49,
  "summary": "Short description…",
  "image": "https://…",
  "importance": 87,
  "rank": 0.94,
  "categories": ["founding"],
  "source": { "wikidata": "Q12345", "wikipedia": "https://en.wikipedia.org/wiki/…" },
  "curated": false
}
```
- Years are integers, with negative values for BCE (astronomical year numbering: 1 BCE = 0).
- `importance` is the raw Wikipedia sitelink count; `rank` (0–1) is its percentile within the event's category, used for bubble size and the density cap. See [docs/data-spike.md](docs/data-spike.md).
- `curated` and later hand-written fields allow moving to the hybrid (dataset + curation) model without changing the schema.

**Known risks:** Wikidata is biased toward modern and European events; ancient dates are fuzzy; coordinates are sometimes missing or wrong. For v1 these are acceptable and noted, not fixed.

## 6. Technical approach

- **No frontend framework.** Native web platform: vanilla custom elements, ES modules, modern CSS.
- **Components (initial):**
  - `<historia-app>`: layout and wiring
  - `<historia-map>`: SVG map plus bubble layer
  - `<historia-timeline>`: scrubber, axis and play controls
  - `<historia-shelf>`: detail view
- **Map:** Natural Earth / world-atlas data, projected with `d3-geo` (or pre-rendered to a static SVG path at build time). Bubbles are SVG to start; switch that layer to Canvas only if performance requires it.
- **State:** a small `EventTarget`-based store (`currentYear`, `isPlaying`, `selectedEventId`, `hoveredEventId`).
- **Animation:** one `requestAnimationFrame` loop; pointer events for input.
- **CSS:** design tokens as custom properties, `@layer`, nesting, container queries, `:has()`, `@property`, view transitions, `<dialog>`/popover, anchor positioning, customizable `<select>`, with progressive enhancement where support is uneven. **No styles hidden inside JS**, so the user can refine all visuals in CSS.
- **Tooling:** Vite as a dev server only (CSS hot reload). Output is static files and can be hosted anywhere.
- **Target:** current desktop Chrome, Safari and Firefox.

### Framework revisit triggers
Claude should raise this proactively when:
- Hand-written DOM updates in UI-heavy parts (shelf, filters, lists) get tedious → suggest **Lit** for those components only.
- We need routing, a page per milestone or SEO → suggest **SvelteKit** (or Astro for content pages).
- Shared state becomes hard to follow → consider signals or a framework.

## 7. Roles

- **Claude:** project structure, data pipeline, components, interaction and animation logic, performance.
- **The user:** design direction, CSS and design engineering, interaction tuning, detail polish, product decisions.

## 8. Open questions

- Detail view form: side shelf, bottom sheet or full page? (Prototype, then decide.)
- Visual direction for the map and bubbles: style, color, how much detail on the map? (Claude Design phase.)
- Exact compression curve for the time scale, and the starting moment.
- Bubble size: encode importance, event type or nothing?
- ~~Single-date vs. long events~~ Decided: events with an end year (3+ years) are spans with a lifetime ring and a timeline bar (see docs/territories.md).
- Category list for later, and the template for rich milestone details.
- How connections will be shown once they're in scope.
- Domain and handle availability for "historrery".

## 9. Next steps

1. **Review this spec**, then edit and cut anything that doesn't feel right.
2. **Data spike:** run a first Wikidata query and see how many usable events come back, and how they're spread across eras and regions.
3. **Design exploration (Claude Design):** map style, bubble treatment, timeline and axis look.
4. **Plan (Claude Code, plan mode):** break v1 into small, testable steps in `plan.md`.
5. **Build** the scrubber + map prototype first, before anything else.
