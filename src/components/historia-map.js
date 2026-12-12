// <historia-map>: world map with historical territories and event bubbles for
// the current time window.
//
// Light DOM on purpose: all styling lives in src/styles/map.css.
// Tunables read from CSS custom properties (see tokens.css).

import { geoPath, geoGraticule10 } from 'd3-geo';
import { feature } from 'topojson-client';
import land110m from 'world-atlas/land-110m.json';
import { store } from '../store.js';
import { cssNumber, dateLabel, eventsInWindow, KINDS } from '../events.js';
import { formatYear, tToYear, windowYears, roundSpan } from '../time-scale.js';
import { makeProjection, MAP_WIDTH as W, MAP_HEIGHT as H } from '../projection.js';
import { fromCliopatriaYear, isOngoing } from '../territories.js';

const SVG = 'http://www.w3.org/2000/svg';

// Which layers the map shows. Set as a .map--view-<id> modifier on the host; map.css
// hides the other layer, and the hidden layer skips its DOM work.
const VIEWS = [
  { id: 'events', label: 'Events' },
  { id: 'both', label: 'Both' },
  { id: 'territories', label: 'Territories' },
];
const VIEW_KEY = 'historrery:view';

// Remember the viewer's choice in this browser (optional; storage can be blocked).
function readSavedView() {
  try {
    const v = localStorage.getItem(VIEW_KEY);
    return VIEWS.some((x) => x.id === v) ? v : 'both';
  } catch {
    return 'both';
  }
}

class HistoriaMap extends HTMLElement {
  #events = [];
  #bubbles = new Map(); // id → <g class="bubble">
  #frame = 0;
  #els = {};
  #territories = null; // { polities, paths, rows } from territories.json
  #shapes = new Map(); // polity index → { path, label }
  #territoryYear = null;

  set events(list) {
    const projection = this.projection;
    for (const e of list) [e.x, e.y] = projection([e.lon, e.lat]);
    this.#events = list;
    this.#schedule();
  }

  set territories(data) {
    this.#territories = data;
    this.#territoryYear = null;
    this.#schedule();
  }

  connectedCallback() {
    this.projection = makeProjection();
    const path = geoPath(this.projection);

    this.innerHTML = `
      <!-- Two stacked SVGs: bubbles change every frame, territories only when
           borders change. Separate layers keep the bubbles from repainting the map. -->
      <div class="map__stack">
        <svg class="map__layer map__layer--base" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="World map of historical territories and events">
          <path class="map__sphere" d="${path({ type: 'Sphere' })}"></path>
          <path class="map__graticule" d="${path(geoGraticule10())}"></path>
          <path class="map__land" d="${path(feature(land110m, land110m.objects.land))}"></path>
          <g class="map__territories"></g>
          <g class="map__territory-labels" aria-hidden="true"></g>
        </svg>
        <svg class="map__layer map__layer--bubbles" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          <g class="map__bubbles"></g>
        </svg>
      </div>
      <div class="readout" aria-live="polite">
        <div class="readout__year"></div>
        <div class="readout__meta"></div>
      </div>
      <div class="map__footer">
      <div class="legend">
        <fieldset class="view-switch">
          <legend class="view-switch__legend">Show</legend>
          ${VIEWS.map((v) => `<label class="view-switch__option"><input class="view-switch__input" type="radio" name="map-view" value="${v.id}"><span class="view-switch__label">${v.label}</span></label>`).join('')}
        </fieldset>
        <ul class="legend__kinds">
          ${KINDS.map((k) => `<li class="legend__kind" data-kind="${k.id}">${k.label}</li>`).join('')}
        </ul>
      </div>
      <p class="map__credits">
        Events: <a href="https://www.wikidata.org" target="_blank" rel="noopener">Wikidata</a> ·
        Territories: <a href="https://github.com/Seshat-Global-History-Databank/cliopatria" target="_blank" rel="noopener">Cliopatria</a>,
        Seshat Global History Databank (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>), simplified
      </p>
      </div>
      <div class="tooltip" role="tooltip"></div>
    `;
    this.#els = {
      territories: this.querySelector('.map__territories'),
      labels: this.querySelector('.map__territory-labels'),
      bubbles: this.querySelector('.map__bubbles'),
      year: this.querySelector('.readout__year'),
      meta: this.querySelector('.readout__meta'),
      tooltip: this.querySelector('.tooltip'),
    };

    this.#els.bubbles.addEventListener('pointerover', this.#onOver);
    this.#els.bubbles.addEventListener('pointerout', this.#onOut);
    this.#els.bubbles.addEventListener('click', this.#onClick);
    this.#els.territories.addEventListener('pointerover', this.#onTerritoryOver);
    this.#els.territories.addEventListener('pointerout', this.#onOut);
    this.#els.territories.addEventListener('click', this.#onTerritoryClick);
    this.querySelector('.view-switch').addEventListener('change', (ev) => this.#setView(ev.target.value));
    this.#setView(readSavedView());
    store.addEventListener('change', this.#schedule);
    this.#schedule();
  }

  disconnectedCallback() {
    store.removeEventListener('change', this.#schedule);
  }

  #schedule = () => {
    if (!this.#frame) this.#frame = requestAnimationFrame(() => ((this.#frame = 0), this.#render()));
  };

  #render() {
    const { t, selectedId, hoveredId } = store.state;
    const half = cssNumber(this, '--history-window', 0.014);
    const visible = eventsInWindow(this.#events, t, half, {
      max: cssNumber(this, '--history-max-bubbles', 90),
      spanShare: cssNumber(this, '--history-span-share', 0.35),
      regionReserve: cssNumber(this, '--history-region-reserve', 3),
      regionCap: cssNumber(this, '--history-region-cap', 0.33),
      spanFade: cssNumber(this, '--history-span-fade', 2.5),
    });
    const year = tToYear(t);
    this.#markMoving(t);
    const showEvents = this.#view !== 'territories';
    const showTerritories = this.#view !== 'events';
    if (showTerritories) {
      this.#renderTerritories(year);
      this.#markSelectedTerritory(selectedId);
    }
    const keep = new Set();

    for (const { event: e, strength } of visible) {
      keep.add(e.id);
      const g = this.#bubbles.get(e.id) ?? this.#createBubble(e);
      g.style.setProperty('--strength', strength.toFixed(3));
      if (e.isSpan) {
        // How far through its lifetime the span is: 0 at its start, 1 at its end.
        const progress = Math.min(1, Math.max(0, (year - e.year) / (e.end - e.year)));
        g.style.setProperty('--progress', progress.toFixed(3));
        g.classList.toggle('bubble--active', year >= e.year && year <= e.end);
      }
      g.classList.toggle('bubble--selected', e.id === selectedId);
      g.classList.toggle('bubble--hovered', e.id === hoveredId);
    }

    for (const [id, g] of this.#bubbles) {
      if (!keep.has(id)) {
        g.remove();
        this.#bubbles.delete(id);
      }
    }

    if (this.#tipSource === 'bubble' && hoveredId && !keep.has(hoveredId)) this.#hideTooltip();

    const span = roundSpan(windowYears(t, half));
    const parts = [];
    if (showEvents) parts.push(`±${span.toLocaleString('en-US')} years`, `${visible.length} events`);
    if (showTerritories && this.#territories) parts.push(`${this.#shapes.size} territories`);
    this.#els.year.textContent = formatYear(tToYear(t));
    this.#els.meta.textContent = parts.join(' · ');
  }

  #view = 'both';

  #setView(view) {
    this.#view = view;
    for (const v of VIEWS) this.classList.toggle(`map--view-${v.id}`, v.id === view);
    for (const input of this.querySelectorAll('.view-switch__input')) input.checked = input.value === view;
    try { localStorage.setItem(VIEW_KEY, view); } catch {}
    // Hidden layers skip their DOM work, so force a fresh territory pass on return.
    this.#territoryYear = null;
    this.#lastTerritoryUpdate = 0;
    if (view === 'territories') this.#hideTooltip();
    this.#schedule();
  }

  // Sizes, colors and the span growth curve all come from map.css.
  #createBubble(e) {
    const g = document.createElementNS(SVG, 'g');
    g.setAttribute('class', e.isSpan ? 'bubble bubble--span' : 'bubble');
    g.dataset.id = e.id;
    g.dataset.kind = e.kind;
    g.style.setProperty('--rank', e.rank);
    // Spans: how long they lasted, 0 (3 years) → 1 (1,000+ years), log scale.
    if (e.isSpan) g.style.setProperty('--duration', Math.min(1, Math.log10(e.end - e.year) / 3).toFixed(3));

    const dot = document.createElementNS(SVG, 'circle');
    dot.setAttribute('class', 'bubble__dot');
    dot.setAttribute('cx', e.x.toFixed(1));
    dot.setAttribute('cy', e.y.toFixed(1));
    dot.setAttribute('r', '5');
    g.append(dot);

    this.#els.bubbles.append(g);
    this.#bubbles.set(e.id, g);
    return g;
  }

  // Territories change by whole years, so only touch the DOM when the year does,
  // and at most every --territory-update-ms while scrubbing or playing (redrawing
  // dozens of translucent shapes every frame is the expensive part). A trailing
  // update always lands on the exact year.
  #lastTerritoryUpdate = 0;
  #territoryTimer = 0;
  #lastT = null;
  #movingTimer = 0;

  // .map--moving is on while time is changing, so CSS can skip costly effects
  // (e.g. territory fade-ins) mid-scrub and use them once things settle.
  #markMoving(t) {
    if (t === this.#lastT) return;
    this.#lastT = t;
    this.classList.add('map--moving');
    clearTimeout(this.#movingTimer);
    this.#movingTimer = setTimeout(() => this.classList.remove('map--moving'), 250);
  }

  #renderTerritories(year) {
    if (!this.#territories) return;
    const y = Math.round(year);
    const cy = y <= 0 ? y - 1 : y; // astronomical → Cliopatria (no year 0)
    if (cy === this.#territoryYear) return;

    const now = performance.now();
    const interval = cssNumber(this, '--territory-update-ms', 120);
    if (now - this.#lastTerritoryUpdate < interval) {
      clearTimeout(this.#territoryTimer);
      // Trailing pass through the full render, so the readout's count updates too.
      this.#territoryTimer = setTimeout(() => this.#schedule(), interval);
      return;
    }
    this.#lastTerritoryUpdate = now;
    this.#territoryYear = cy;

    const { rows, paths, polities, dataEnd } = this.#territories;
    const active = new Map(); // polity index → the snapshot row valid this year
    for (const r of rows) {
      if (r.f > cy) break; // rows are sorted by start year
      // Snapshots reaching the dataset's last year carry on to the present.
      if (r.t >= cy || isOngoing(r.t, dataEnd)) active.set(r.p, r);
    }

    for (const [p, row] of active) {
      let shape = this.#shapes.get(p);
      if (!shape) {
        const el = document.createElementNS(SVG, 'path');
        el.setAttribute('class', 'territory');
        el.dataset.p = p;
        el.dataset.hue = polities[p].h;
        this.#els.territories.append(el);
        shape = { el, label: null, row: null };
        this.#shapes.set(p, shape);
      }
      if (shape.row === row) continue;
      shape.row = row;
      shape.el.setAttribute('d', paths[row.d]);
      if (row.c) {
        if (!shape.label) {
          shape.label = document.createElementNS(SVG, 'text');
          shape.label.setAttribute('class', 'map__territory-label');
          shape.label.textContent = polities[p].n;
          this.#els.labels.append(shape.label);
        }
        shape.label.setAttribute('x', row.c[0]);
        shape.label.setAttribute('y', row.c[1]);
      } else if (shape.label) {
        shape.label.remove();
        shape.label = null;
      }
    }

    for (const [p, shape] of this.#shapes) {
      if (active.has(p)) continue;
      shape.el.remove();
      shape.label?.remove();
      this.#shapes.delete(p);
    }
  }

  #byId(id) {
    return this.#events.find((e) => e.id === id);
  }

  #tipSource = null; // 'bubble' | 'territory'

  #showTooltip({ title, sub, x, y, kind = null, hue = null }) {
    const host = this.getBoundingClientRect();
    const tip = this.#els.tooltip;
    tip.innerHTML = `<strong class="tooltip__title"></strong><span class="tooltip__meta"></span>`;
    tip.firstChild.textContent = title;
    tip.lastChild.textContent = sub;
    tip.style.setProperty('--x', `${x - host.left}px`);
    tip.style.setProperty('--y', `${y - host.top}px`);
    if (kind) tip.dataset.kind = kind; else delete tip.dataset.kind;
    if (hue != null) tip.dataset.hue = hue; else delete tip.dataset.hue;
    tip.classList.add('tooltip--open');
  }

  #onOver = (ev) => {
    const c = ev.target.closest('.bubble');
    if (!c) return;
    const e = this.#byId(c.dataset.id);
    const box = c.querySelector('.bubble__dot').getBoundingClientRect();
    this.#tipSource = 'bubble';
    this.#showTooltip({ title: e.title, sub: dateLabel(e), x: box.left + box.width / 2, y: box.top, kind: e.kind });
    store.set({ hoveredId: e.id });
  };

  #onTerritoryOver = (ev) => {
    const el = ev.target.closest('.territory');
    if (!el) return;
    const polity = this.#territories.polities[el.dataset.p];
    const fmt = (y) => formatYear(fromCliopatriaYear(y));
    const until = isOngoing(polity.t, this.#territories.dataEnd) ? 'present' : fmt(polity.t);
    this.#tipSource = 'territory';
    this.#showTooltip({ title: polity.n, sub: `${fmt(polity.f)} – ${until}`, x: ev.clientX, y: ev.clientY - 6, hue: polity.h });
    // Its linked event's id, or its own territory entry id ("T<index>"):
    // either way the timeline shows its lifetime.
    store.set({ hoveredId: this.#territories.selectIds[el.dataset.p] });
  };

  #onTerritoryClick = (ev) => {
    const el = ev.target.closest('.territory');
    if (el) store.set({ selectedId: this.#territories.selectIds[el.dataset.p] });
  };

  // Highlight the territory whose event or entry is selected.
  #markSelectedTerritory(selectedId) {
    if (!this.#territories) return;
    for (const [p, shape] of this.#shapes) {
      shape.el.classList.toggle('territory--selected', selectedId != null && this.#territories.selectIds[p] === selectedId);
    }
  }

  #onOut = (ev) => {
    if (ev.target.closest('.bubble, .territory')) this.#hideTooltip();
  };

  #hideTooltip() {
    this.#els.tooltip.classList.remove('tooltip--open');
    this.#tipSource = null;
    store.set({ hoveredId: null });
  }

  #onClick = (ev) => {
    const c = ev.target.closest('.bubble');
    if (c) store.set({ selectedId: c.dataset.id });
  };
}

customElements.define('historia-map', HistoriaMap);
