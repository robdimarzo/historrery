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
import { fromCliopatriaYear, isOngoing, loadTerritoryDetail } from '../territories.js';

const SVG = 'http://www.w3.org/2000/svg';

// Coastline detail by zoom: the 110m land ships with the app; finer Natural
// Earth land (same world-atlas package) loads only once someone zooms past
// the token's level. The territory clip follows whichever is showing.
// (1:10m was tried: ~830 KB gzip and a 5 MB path that halved the frame rate
// even when zoomed in. 50m costs nothing measurable.)
const LAND_LEVELS = [
  { id: '50m', token: '--map-land-50m-zoom', fallback: 2, load: () => import('world-atlas/land-50m.json') },
];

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
    this.classList.remove('map--territories-loading');
    this.#updateTerritoryDetail(this.#camera.k); // in case we're already zoomed in
    this.#schedule();
  }

  /** Whether the current view draws territories (main.js loads them first if so). */
  get showsTerritories() {
    return this.#view !== 'events';
  }

  // Territories load after events (main.js). Until they arrive, a view that
  // shows them carries .map--territories-loading and the readout says so.
  #territoriesFailed = false;

  territoriesFailed() {
    this.#territoriesFailed = true;
    this.classList.remove('map--territories-loading');
    this.#schedule();
  }

  // Finer territory shapes, fetched the first time someone zooms past
  // --map-territory-detail-zoom. Once here they're used at every zoom (drawing
  // them costs no more than the coarse ones; only the download is heavier).
  #detailState = 'none'; // 'none' | 'loading' | 'ready' | 'failed'

  #updateTerritoryDetail(k) {
    if (this.#detailState !== 'none' || !this.#territories) return;
    if (k < cssNumber(this, '--map-territory-detail-zoom', 2)) return;
    this.#detailState = 'loading';
    loadTerritoryDetail().then(({ paths, rows }) => {
      // Rows line up with territories.json's, so each row just gets its finer shape.
      this.#territories.rows.forEach((row, i) => {
        if (rows[i] >= 0) row.fine = paths[rows[i]];
      });
      this.#detailState = 'ready';
      this.#refreshTerritoryShapes();
    }, (err) => {
      console.warn(err);
      this.#detailState = 'failed';
    });
  }

  // Re-set every shown territory's path (e.g. once finer shapes arrive).
  #refreshTerritoryShapes() {
    for (const shape of this.#shapes.values()) shape.row = null;
    this.#territoryYear = null;
    this.#lastTerritoryUpdate = 0;
    this.#schedule();
  }

  connectedCallback() {
    this.projection = makeProjection();
    const path = geoPath(this.projection);

    this.innerHTML = `
      <!-- Two stacked SVGs: bubbles change every frame, territories only when
           borders change. Separate layers keep the bubbles from repainting the map. -->
      <div class="map__stack" tabindex="0" role="group" aria-label="World map. Plus and minus zoom, arrow keys pan, 0 resets.">
        <svg class="map__layer map__layer--base" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="World map of historical territories and events">
          <path class="map__sphere" d="${path({ type: 'Sphere' })}"></path>
          <path class="map__graticule" d="${path(geoGraticule10())}"></path>
          <defs>
            <!-- Territories are clipped to the land below, so their coasts follow the map's. -->
            <clipPath id="map-land-clip"><use href="#map-land"></use></clipPath>
          </defs>
          <path class="map__land" id="map-land" d="${path(feature(land110m, land110m.objects.land))}"></path>
          <g class="map__territories"></g>
          <g class="map__territory-labels" aria-hidden="true"></g>
        </svg>
        <svg class="map__layer map__layer--bubbles" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          <g class="map__bubbles"></g>
        </svg>
      </div>
      <div class="readout" aria-live="polite">
        <div class="readout__year"><span class="readout__number"></span> <span class="readout__era"></span></div>
        <div class="readout__meta"></div>
      </div>
      <div class="zoom" role="group" aria-label="Map zoom">
        <button class="zoom__button" type="button" value="in" aria-label="Zoom in">
          <svg class="zoom__icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>
        </button>
        <button class="zoom__button" type="button" value="out" aria-label="Zoom out">
          <svg class="zoom__icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10"/></svg>
        </button>
        <button class="zoom__button" type="button" value="reset" aria-label="Show the whole world">
          <svg class="zoom__icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/></svg>
        </button>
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
      year: this.querySelector('.readout__number'),
      era: this.querySelector('.readout__era'),
      meta: this.querySelector('.readout__meta'),
      tooltip: this.querySelector('.tooltip'),
      stack: this.querySelector('.map__stack'),
      land: this.querySelector('.map__land'),
      layers: [...this.querySelectorAll('.map__layer')],
      zoomButtons: [...this.querySelectorAll('.zoom__button')],
    };

    this.#els.bubbles.addEventListener('pointerover', this.#onOver);
    this.#els.bubbles.addEventListener('pointerout', this.#onOut);
    this.#els.bubbles.addEventListener('click', this.#onClick);
    this.#els.territories.addEventListener('pointerover', this.#onTerritoryOver);
    this.#els.territories.addEventListener('pointerout', this.#onOut);
    this.#els.territories.addEventListener('click', this.#onTerritoryClick);
    this.querySelector('.view-switch').addEventListener('change', (ev) => this.#setView(ev.target.value));
    this.#bindZoom();
    this.#setView(readSavedView());
    store.addEventListener('change', this.#schedule);
    this.#schedule();
  }

  disconnectedCallback() {
    store.removeEventListener('change', this.#schedule);
    document.removeEventListener('keydown', this.#onZoomKey);
  }

  #schedule = () => {
    if (!this.#frame) this.#frame = requestAnimationFrame(() => ((this.#frame = 0), this.#render()));
  };

  #render() {
    const { t, selectedId, hoveredId } = store.state;
    if (this.#cameraDirty) this.#applyCamera();
    const zoomed = this.#camera.k > 1.001;
    const half = cssNumber(this, '--history-window', 0.014);
    const visible = eventsInWindow(this.#events, t, half, {
      max: cssNumber(this, '--history-max-bubbles', 90),
      spanShare: cssNumber(this, '--history-span-share', 0.35),
      regionReserve: cssNumber(this, '--history-region-reserve', 3),
      regionCap: cssNumber(this, '--history-region-cap', 0.33),
      spanFade: cssNumber(this, '--history-span-fade', 2.5),
      // Zoomed in: only what's in view (plus a margin, so bubbles at the edge
      // don't pop) competes for the slots.
      bounds: zoomed ? this.#viewBounds(cssNumber(this, '--map-zoom-margin', 0.04)) : null,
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
    if (showEvents) parts.push(`±${span.toLocaleString('en-US')} years`, `${visible.length} events${zoomed ? ' in view' : ''}`);
    if (showTerritories && this.#territories) parts.push(`${this.#shapes.size} territories`);
    else if (showTerritories) parts.push(this.#territoriesFailed ? 'territories unavailable' : 'loading territories…');
    // "476 CE" → number + era, so the era letters can be set in small caps.
    const [number, era = ''] = formatYear(tToYear(t)).split(' ');
    this.#els.year.textContent = number;
    this.#els.era.textContent = era;
    this.#els.era.hidden = !era;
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
    if (view !== 'events' && !this.#territories && !this.#territoriesFailed) {
      this.classList.add('map--territories-loading');
      this.dispatchEvent(new CustomEvent('historia-territories-wanted'));
    }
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
      shape.el.setAttribute('d', row.fine ?? paths[row.d]);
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

  // ── Zoom & pan ──────────────────────────────────────────────────────
  // The camera is the visible box in map units: top-left (x, y) and zoom k
  // (1 = whole world). It is applied as the viewBox of both stacked SVGs, and
  // as --map-zoom on the host so CSS can keep bubbles, strokes and labels at a
  // steady size on screen (see map.css). Changes are applied in #render, so
  // the viewBox and the bubble selection always land in the same frame.
  #camera = { x: 0, y: 0, k: 1 };
  #cameraDirty = false;
  #tween = 0;
  #pointers = new Map(); // pointerId → { x, y } (client px)
  #drag = null; // { x, y, camera, moved } at the start of a drag
  #pinch = null; // { dist, k } at the start of a two-finger pinch
  #suppressClick = false;

  #bindZoom() {
    const stack = this.#els.stack;
    stack.addEventListener('wheel', this.#onWheel, { passive: false });
    stack.addEventListener('pointerdown', this.#onPointerDown);
    stack.addEventListener('pointermove', this.#onPointerMove);
    stack.addEventListener('pointerup', this.#onPointerUp);
    stack.addEventListener('pointercancel', this.#onPointerUp);
    stack.addEventListener('dblclick', this.#onDoubleClick);
    stack.addEventListener('keydown', this.#onPanKey);
    // A drag that ends over a bubble or territory must not select it.
    stack.addEventListener('click', (ev) => {
      if (!this.#suppressClick) return;
      this.#suppressClick = false;
      ev.stopPropagation();
    }, { capture: true });
    this.querySelector('.zoom').addEventListener('click', (ev) => {
      const button = ev.target.closest('.zoom__button');
      if (button) this.#zoomCommand(button.value);
    });
    document.addEventListener('keydown', this.#onZoomKey);
    this.#cameraDirty = true;
  }

  #clampCamera({ x, y, k }) {
    k = Math.min(cssNumber(this, '--map-zoom-max', 8), Math.max(1, k));
    const w = W / k, h = H / k;
    return { k, x: Math.min(W - w, Math.max(0, x)), y: Math.min(H - h, Math.max(0, y)) };
  }

  #setCamera(next) {
    this.#camera = this.#clampCamera(next);
    this.#cameraDirty = true;
    this.#schedule();
  }

  #applyCamera() {
    this.#cameraDirty = false;
    const { x, y, k } = this.#camera;
    const box = `${x.toFixed(2)} ${y.toFixed(2)} ${(W / k).toFixed(2)} ${(H / k).toFixed(2)}`;
    for (const svg of this.#els.layers) svg.setAttribute('viewBox', box);
    this.style.setProperty('--map-zoom', k.toFixed(4));
    const zoomed = k > 1.001;
    this.classList.toggle('map--zoomed', zoomed);
    const max = cssNumber(this, '--map-zoom-max', 8);
    for (const b of this.#els.zoomButtons) {
      b.disabled = b.value === 'in' ? k >= max - 0.001 : !zoomed;
    }
    this.#updateLand(k);
    this.#updateTerritoryDetail(k);
  }

  // Show the land level the zoom calls for, both ways: the fine coasts are
  // far too heavy to repaint for the whole world, so zooming out goes back
  // to 110m. Built paths are cached; each level loads at most once.
  #landShown = -1; // index into LAND_LEVELS, -1 = 110m
  #landPaths = new Map(); // level index → path d (-1 = the 110m d)
  #landLoading = new Set();

  #updateLand(k) {
    if (!this.#landPaths.has(-1)) this.#landPaths.set(-1, this.#els.land.getAttribute('d'));
    let want = -1;
    LAND_LEVELS.forEach((l, i) => { if (k >= cssNumber(this, l.token, l.fallback)) want = i; });
    if (want === this.#landShown) return;
    // While a finer level loads, show the best one we already have.
    let have = want;
    while (!this.#landPaths.has(have)) have--;
    if (have !== this.#landShown) {
      this.#landShown = have;
      this.#els.land.setAttribute('d', this.#landPaths.get(have));
    }
    if (have === want || this.#landLoading.has(want)) return;
    this.#landLoading.add(want);
    LAND_LEVELS[want].load().then(({ default: topo }) => {
      this.#landPaths.set(want, geoPath(this.projection).digits(1)(feature(topo, topo.objects.land)));
      this.#landLoading.delete(want);
      this.#updateLand(this.#camera.k); // the zoom may have moved on meanwhile
    }, () => this.#landLoading.delete(want));
  }

  /** The visible box in map units, grown by `margin` × its size on each side. */
  #viewBounds(margin = 0) {
    const { x, y, k } = this.#camera;
    const w = W / k, h = H / k;
    return { x0: x - w * margin, y0: y - h * margin, x1: x + w * (1 + margin), y1: y + h * (1 + margin) };
  }

  // Map units per screen pixel and the letterbox offset, from the layout box
  // and the camera (not getScreenCTM, which lags until the frame applies it).
  #screenFit() {
    const rect = this.#els.layers[0].getBoundingClientRect();
    const { k } = this.#camera;
    const scale = Math.min(rect.width / (W / k), rect.height / (H / k)); // px per map unit
    return {
      scale,
      left: rect.left + (rect.width - (W / k) * scale) / 2,
      top: rect.top + (rect.height - (H / k) * scale) / 2,
    };
  }

  #toMap(clientX, clientY) {
    const { scale, left, top } = this.#screenFit();
    return [this.#camera.x + (clientX - left) / scale, this.#camera.y + (clientY - top) / scale];
  }

  /** Zoom to k, keeping the map point [mx, my] under the same screen spot. */
  #zoomAt([mx, my], k, camera = this.#camera) {
    const target = this.#clampCamera({ ...camera, k });
    const f = camera.k / target.k;
    return this.#clampCamera({ k: target.k, x: mx - (mx - camera.x) * f, y: my - (my - camera.y) * f });
  }

  #stopTween() {
    cancelAnimationFrame(this.#tween);
    this.#tween = 0;
  }

  /** Ease to a camera over --map-zoom-duration (0 under reduced motion). */
  #animateTo(target) {
    this.#stopTween();
    target = this.#clampCamera(target);
    const from = this.#camera;
    const ms = cssNumber(this, '--map-zoom-duration', 300);
    if (ms <= 0) return this.#setCamera(target);
    const centre = (c) => [c.x + W / c.k / 2, c.y + H / c.k / 2];
    const [ax, ay] = centre(from), [bx, by] = centre(target);
    const la = Math.log(from.k), lb = Math.log(target.k);
    const start = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - start) / ms);
      const e = 1 - (1 - p) ** 3;
      const k = Math.exp(la + (lb - la) * e);
      const cx = ax + (bx - ax) * e, cy = ay + (by - ay) * e;
      this.#setCamera({ k, x: cx - W / k / 2, y: cy - H / k / 2 });
      this.#tween = p < 1 ? requestAnimationFrame(step) : 0;
    };
    this.#tween = requestAnimationFrame(step);
  }

  #zoomCommand(command) {
    const step = cssNumber(this, '--map-zoom-step', 2);
    const { x, y, k } = this.#camera;
    const centre = [x + W / k / 2, y + H / k / 2];
    if (command === 'in') this.#animateTo(this.#zoomAt(centre, k * step));
    else if (command === 'out') this.#animateTo(this.#zoomAt(centre, k / step));
    else if (command === 'reset') this.#animateTo({ x: 0, y: 0, k: 1 });
  }

  #onWheel = (ev) => {
    ev.preventDefault();
    this.#stopTween();
    this.#hideTooltip();
    // Trackpad pinches arrive as wheel events with ctrlKey and small deltas.
    const speed = cssNumber(this, '--map-wheel-speed', 0.002) * (ev.ctrlKey ? 5 : 1);
    const dy = ev.deltaY * (ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? 400 : 1);
    this.#setCamera(this.#zoomAt(this.#toMap(ev.clientX, ev.clientY), this.#camera.k * Math.exp(-dy * speed)));
  };

  #onDoubleClick = (ev) => {
    const step = cssNumber(this, '--map-zoom-step', 2);
    this.#animateTo(this.#zoomAt(this.#toMap(ev.clientX, ev.clientY), this.#camera.k * step));
  };

  #onPointerDown = (ev) => {
    if (ev.button !== 0) return;
    this.#stopTween();
    this.#pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (this.#pointers.size === 1) {
      this.#drag = { x: ev.clientX, y: ev.clientY, camera: this.#camera, moved: false };
    } else if (this.#pointers.size === 2) {
      const [a, b] = this.#pointers.values();
      this.#pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), camera: this.#camera };
      this.#drag = null;
    }
  };

  #onPointerMove = (ev) => {
    if (!this.#pointers.has(ev.pointerId)) return;
    this.#pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

    if (this.#pinch && this.#pointers.size === 2) {
      const [a, b] = this.#pointers.values();
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (!this.#pinch.dist) return;
      const mid = this.#toMap((a.x + b.x) / 2, (a.y + b.y) / 2);
      this.#setCamera(this.#zoomAt(mid, this.#pinch.camera.k * (dist / this.#pinch.dist)));
      this.#pinch = { dist, camera: this.#camera };
      return;
    }

    const drag = this.#drag;
    if (!drag) return;
    const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < cssNumber(this, '--map-drag-threshold', 4)) return;
      drag.moved = true;
      this.#els.stack.setPointerCapture(ev.pointerId);
      this.classList.add('map--dragging');
      this.#hideTooltip();
    }
    const { scale } = this.#screenFit();
    this.#setCamera({ ...drag.camera, x: drag.camera.x - dx / scale, y: drag.camera.y - dy / scale });
  };

  #onPointerUp = (ev) => {
    if (!this.#pointers.delete(ev.pointerId)) return;
    if (this.#drag?.moved) this.#suppressClick = true;
    if (this.#pointers.size < 2) this.#pinch = null;
    this.#drag = null;
    this.classList.remove('map--dragging');
  };

  // Arrow keys pan while the map has focus (a quarter of the view per press).
  #onPanKey = (ev) => {
    const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const m = moves[ev.key];
    if (!m || this.#camera.k <= 1.001) return;
    ev.preventDefault();
    const { x, y, k } = this.#camera;
    this.#animateTo({ k, x: x + m[0] * W / k / 4, y: y + m[1] * H / k / 4 });
  };

  // + / - / 0 anywhere on the page (not while typing, not with modifier keys,
  // so the browser's own Cmd/Ctrl zoom keeps working).
  #onZoomKey = (ev) => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (ev.target.closest?.('input, select, textarea, [contenteditable]')) return;
    const command = { '+': 'in', '=': 'in', '-': 'out', _: 'out', 0: 'reset' }[ev.key];
    if (!command) return;
    ev.preventDefault();
    this.#zoomCommand(command);
  };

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
