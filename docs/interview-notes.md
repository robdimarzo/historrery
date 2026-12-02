# Historrery — interview notes

Running notes from the phase 1 idea interview. These feed into `spec.md`.

## Q1 — What is it, and who is it for?

**Concept:** A visual way to explore world events and milestones across recorded human history (~10,000 years, maybe less).

**Core experience:**
- A simple vector (SVG) map of Earth.
- Bubbles on the map mark the general location of each milestone.
- A very large timeline the user can scrub through; milestones appear and disappear as time moves.
- Clicking a milestone opens a detail view (shelf, panel or page; TBD) with:
  - more detail about the milestone
  - related milestones
  - categorizations that follow a consistent template
  - resources to learn more

**Core goal:** Show what was happening in different parts of the world *at the same time*, and how events relate, connect and move over time.

**Audience:** Anyone curious and willing to learn about the world and how everything connects.

## Q2 — Where does the data come from?

**Decision:** Start with **B (an open dataset, e.g. Wikidata)** to prove the concept quickly and see if it's worth refining. Expect to move toward **C (hybrid)**: dataset for candidates, then curate and enrich.

**Implications:**
- v1 is a proof of concept; breadth over polish.
- Need an import pipeline that pulls events with a date and coordinates, then filters out noise.
- The data model should leave room for curation later: hand-written fields, overrides, an "approved" flag.
- Open dataset licensing (Wikidata is CC0) is friendly to this.

## Q3 — What proves the concept is worth refining?

**Decision:** **A, the feel.** Scrubbing the timeline and watching events appear across the map must be compelling on its own. Data quality, connections and map accuracy come after.

**Implications for v1:**
- Put the effort into the map and timeline interaction: smoothness, pacing, how bubbles appear and fade.
- Detail views can be thin (title, date, place, summary, link out).
- Connections between events: out of scope for v1, or a stub at most.
- A modest, decent dataset is enough; it just has to make the scrubbing feel alive.

## Q4 — How should time feel?

**Time scale: B, compressed.** The deep past is squeezed and recent eras are stretched. Axis labels must make the compression visible (e.g. ticks every 1,000 years early on, every 10 years near the present, with clear visual cues where the scale changes).

**What's on the map: X, a moving window.** Events within a window around the scrubber position are shown; bubbles fade in and out as you move.

**Ideas to try while iterating:**
1. **Adaptive window.** The window's width follows the compression, e.g. ±500 years around 5000 BCE but ±5 years around 1900, so the map never feels empty or overloaded.
2. **Distance-based fade.** An event's opacity and size depend on how close it is to the scrubber's center; the exact moment is brightest.
3. **Afterglow.** Events leave a faint ghost after they pass, so you sense where activity has been without clutter.
4. **Density cap.** Show at most N events at once, ranked by an importance score (e.g. Wikipedia sitelink count), so busy eras stay readable.
5. **Play mode.** A play button that moves through time at a steady pace, so the user can watch history unfold.

## Q5 — Platform and how we build

**Platform:** Desktop web first; mobile later. Keep the layout and interactions friendly to a future touch version (pointer events, not mouse-only).

**Collaboration model:** Claude builds the structure, data pipeline and interaction logic. The user (strong in CSS, design engineering, product design and detail) does hands-on design engineering and refinement on top. So the code should keep styling cleanly separate and easy to work in: CSS custom properties as design tokens, `@layer`, and no styles hidden inside JS.

**Stack direction: native web, no frontend framework.**
- Vanilla custom elements (web components) for UI pieces: map, timeline, event bubble, detail shelf.
- SVG world map from Natural Earth / world-atlas data; d3-geo only to project coordinates (or pre-render the map path at build time).
- `requestAnimationFrame` loop for scrubbing and play mode; a small `EventTarget`-based store for shared state (current time, selected event).
- Modern CSS: nesting, `@layer`, container queries, `:has()`, `@property`, view transitions, `<dialog>` / popover, anchor positioning, customizable `<select>`, with progressive enhancement where browser support is still uneven.
- Vite as a dev server only (instant CSS hot reload); the output is plain HTML, CSS and JS modules.
- Data: a Node script queries Wikidata and writes static JSON. No backend for v1.

## Q6 — Framework or not?

**Decision:** Start **vanilla** (custom elements, no framework). Options considered: Svelte 5 (best framework fit: plain scoped CSS, compiles away, SvelteKit for per-milestone pages later), Lit (stays on web components, adds reactive rendering, can be adopted per component), React (not recommended: fights the per-frame animation loop and pulls styling toward CSS-in-JS).

**Revisit when** (Claude should proactively raise it if any of these happen):
- Hand-written DOM updates in UI-heavy parts (detail shelf, filters, search, lists) become tedious or buggy → suggest adding **Lit** to those components only.
- We need routing, a page per milestone, or SEO/server rendering → suggest **SvelteKit** (or Astro for the content pages).
- State shared across many components becomes hard to follow → reconsider a signals library or a framework.

## Q7 — Name

**Decision:** **Historrery** (history + orrery), written as **Hist·orrery** in the wordmark so the seam teaches people how to read it. An orrery is a mechanical model of the planets moving together, a metaphor for history as interconnected motion.

- Plain text (URLs, search, package names): `historrery`.
- Folder and package renamed to `historrery`. The custom element prefix (`historia-*`) stays for now; rename only if it starts causing confusion.
- Considered: Meanwhile, Elsewhere, Loom, Strata, Orrery, Clio, Kairos. Rejected the spelling "historrey" because it reads as a typo of "history."
- To do: check the domain and social handle availability.

## Open questions
- How many milestones for v1?
- What does "related" mean (cause/effect, same theme, same era, same place)?
- How are connections shown on the map (lines, arcs, highlights)?
- Category template: what fields?
- Platform: desktop web first? Mobile?
- Shifting borders and place names over time: needed for v1?
