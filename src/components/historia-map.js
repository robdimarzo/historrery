// <historia-map>: world map with event bubbles for the current time window.
//
// Light DOM on purpose: all styling lives in src/styles/map.css.
// Tunables read from CSS custom properties: --history-window, --history-max-bubbles.

import { geoNaturalEarth1, geoPath, geoGraticule10 } from 'd3-geo';
import { feature } from 'topojson-client';
import land110m from 'world-atlas/land-110m.json';
import { store } from '../store.js';
import { eventsInWindow, KINDS } from '../events.js';
import { formatYear, tToYear, windowYears, roundSpan } from '../time-scale.js';

const W = 960;
const H = 500;
const SVG = 'http://www.w3.org/2000/svg';

class HistoriaMap extends HTMLElement {
  #events = [];
  #circles = new Map(); // id → <circle>
  #frame = 0;
  #els = {};

  set events(list) {
    const projection = this.projection;
    for (const e of list) [e.x, e.y] = projection([e.lon, e.lat]);
    this.#events = list;
    this.#schedule();
  }

  connectedCallback() {
    this.projection = geoNaturalEarth1().fitExtent([[6, 6], [W - 6, H - 6]], { type: 'Sphere' });
    const path = geoPath(this.projection);

    this.innerHTML = `
      <svg class="map" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="World map of historical events">
        <path class="sphere" d="${path({ type: 'Sphere' })}"></path>
        <path class="graticule" d="${path(geoGraticule10())}"></path>
        <path class="land" d="${path(feature(land110m, land110m.objects.land))}"></path>
        <g class="bubbles"></g>
      </svg>
      <div class="readout" aria-live="polite">
        <div class="readout-year"></div>
        <div class="readout-meta"></div>
      </div>
      <ul class="legend">
        ${KINDS.map((k) => `<li data-kind="${k.id}">${k.label}</li>`).join('')}
      </ul>
      <div class="tooltip" role="tooltip"></div>
    `;
    this.#els = {
      bubbles: this.querySelector('.bubbles'),
      year: this.querySelector('.readout-year'),
      meta: this.querySelector('.readout-meta'),
      tooltip: this.querySelector('.tooltip'),
    };

    this.#els.bubbles.addEventListener('pointerover', this.#onOver);
    this.#els.bubbles.addEventListener('pointerout', this.#onOut);
    this.#els.bubbles.addEventListener('click', this.#onClick);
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
    const css = getComputedStyle(this);
    const half = parseFloat(css.getPropertyValue('--history-window')) || 0.014;
    const max = parseInt(css.getPropertyValue('--history-max-bubbles'), 10) || 90;

    const visible = eventsInWindow(this.#events, t, half, max);
    const keep = new Set();

    for (const { event: e, strength } of visible) {
      keep.add(e.id);
      let c = this.#circles.get(e.id);
      if (!c) {
        c = document.createElementNS(SVG, 'circle');
        c.setAttribute('class', 'bubble');
        c.setAttribute('cx', e.x.toFixed(1));
        c.setAttribute('cy', e.y.toFixed(1));
        c.setAttribute('r', '5');
        c.dataset.id = e.id;
        c.dataset.kind = e.kind;
        c.style.setProperty('--rank', e.rank);
        this.#els.bubbles.append(c);
        this.#circles.set(e.id, c);
      }
      c.style.setProperty('--strength', strength.toFixed(3));
      c.classList.toggle('is-selected', e.id === selectedId);
      c.classList.toggle('is-hovered', e.id === hoveredId);
    }

    for (const [id, c] of this.#circles) {
      if (!keep.has(id)) {
        c.remove();
        this.#circles.delete(id);
      }
    }

    if (hoveredId && !keep.has(hoveredId)) this.#hideTooltip();

    const span = roundSpan(windowYears(t, half));
    this.#els.year.textContent = formatYear(tToYear(t));
    this.#els.meta.textContent = `±${span.toLocaleString('en-US')} years · ${visible.length} events`;
  }

  #byId(id) {
    return this.#events.find((e) => e.id === id);
  }

  #onOver = (ev) => {
    const c = ev.target.closest('.bubble');
    if (!c) return;
    const e = this.#byId(c.dataset.id);
    const host = this.getBoundingClientRect();
    const box = c.getBoundingClientRect();
    const tip = this.#els.tooltip;
    tip.innerHTML = `<strong></strong><span></span>`;
    tip.firstChild.textContent = e.title;
    tip.lastChild.textContent = formatYear(e.year);
    tip.style.setProperty('--x', `${box.left + box.width / 2 - host.left}px`);
    tip.style.setProperty('--y', `${box.top - host.top}px`);
    tip.dataset.kind = e.kind;
    tip.toggleAttribute('data-open', true);
    store.set({ hoveredId: e.id });
  };

  #onOut = (ev) => {
    if (ev.target.closest('.bubble')) this.#hideTooltip();
  };

  #hideTooltip() {
    this.#els.tooltip.toggleAttribute('data-open', false);
    store.set({ hoveredId: null });
  }

  #onClick = (ev) => {
    const c = ev.target.closest('.bubble');
    if (c) store.set({ selectedId: c.dataset.id });
  };
}

customElements.define('historia-map', HistoriaMap);
