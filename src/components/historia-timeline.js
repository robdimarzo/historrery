// <historia-timeline>: the compressed time scrubber with play controls.
//
// Exposes the current position as the --t custom property on itself, so the
// handle and window highlight are positioned purely in CSS (timeline.css).
// Tunables read from CSS: --history-play-rate.

import { store } from '../store.js';
import { ERAS, formatYear, makeTicks, tToYear, yearToT } from '../time-scale.js';

const DENSITY_BINS = 400;

class HistoriaTimeline extends HTMLElement {
  #els = {};
  #dragging = false;
  #lastFrame = 0;
  #byId = new Map();

  /** Territory entries: looked up for the span bar, but not part of the density strip. */
  set extraEntries(list) {
    for (const e of list) this.#byId.set(e.id, e);
  }

  set events(list) {
    for (const e of list) this.#byId.set(e.id, e);
    // Event density along the (compressed) axis, sqrt-scaled so quiet eras stay visible.
    const bins = new Array(DENSITY_BINS).fill(0);
    for (const e of list) bins[Math.min(DENSITY_BINS - 1, Math.floor(e.t * DENSITY_BINS))]++;
    const max = Math.sqrt(Math.max(...bins));
    const d = bins
      .map((n, i) => (n ? `M${i} 40V${(40 - (Math.sqrt(n) / max) * 38).toFixed(1)}h1V40z` : ''))
      .join('');
    this.querySelector('.timeline__density path').setAttribute('d', d);
  }

  connectedCallback() {
    this.innerHTML = `
      <div class="timeline__controls">
        <button class="timeline__play" type="button" aria-pressed="false" aria-label="Play">
          <svg class="timeline__icon" viewBox="0 0 16 16" aria-hidden="true"><path class="timeline__glyph timeline__glyph--play" d="M4 2.5v11l9-5.5z"/><path class="timeline__glyph timeline__glyph--pause" d="M4 2.5h3v11H4zM9 2.5h3v11H9z"/></svg>
        </button>
        <select class="timeline__speed" aria-label="Playback speed">
          <option value="0.5">0.5×</option>
          <option value="1" selected>1×</option>
          <option value="2">2×</option>
          <option value="4">4×</option>
        </select>
      </div>
      <div class="timeline__track" role="slider" tabindex="0" aria-label="Point in history" aria-valuemin="0" aria-valuemax="1000">
        <svg class="timeline__density" viewBox="0 0 ${DENSITY_BINS} 40" preserveAspectRatio="none" aria-hidden="true"><path/></svg>
        <ol class="timeline__eras" aria-hidden="true">
          ${ERAS.map((e) => `<li class="timeline__era" style="--from:${yearToT(e.from)};--to:${yearToT(e.to)}">${e.name}</li>`).join('')}
        </ol>
        <ol class="timeline__ticks" aria-hidden="true"></ol>
        <div class="timeline__window" aria-hidden="true"></div>
        <div class="timeline__span-bar" aria-hidden="true"><span class="timeline__span-label"></span></div>
        <div class="timeline__handle" aria-hidden="true"></div>
      </div>
    `;
    this.#els = {
      track: this.querySelector('.timeline__track'),
      ticks: this.querySelector('.timeline__ticks'),
      play: this.querySelector('.timeline__play'),
      speed: this.querySelector('.timeline__speed'),
      spanBar: this.querySelector('.timeline__span-bar'),
    };

    const { track, play, speed } = this.#els;
    track.addEventListener('pointerdown', this.#onPointerDown);
    track.addEventListener('pointermove', this.#onPointerMove);
    track.addEventListener('pointerup', this.#onPointerUp);
    track.addEventListener('pointercancel', this.#onPointerUp);
    track.addEventListener('keydown', this.#onKey);
    play.addEventListener('click', () => this.#togglePlay());
    speed.addEventListener('change', () => store.set({ speed: Number(speed.value) }));
    document.addEventListener('keydown', this.#onGlobalKey);

    new ResizeObserver(() => this.#renderTicks()).observe(track);
    store.addEventListener('change', this.#onStore);
    this.#update();
  }

  #renderTicks() {
    const width = this.#els.track.clientWidth;
    this.#els.ticks.innerHTML = makeTicks(width)
      .map((k) => `<li class="timeline__tick" style="--x:${k.t}" data-step="${k.step}">${k.label}</li>`)
      .join('');
  }

  #onStore = (ev) => {
    const { keys } = ev.detail;
    if (keys.includes('playing') && store.state.playing) {
      this.#lastFrame = performance.now();
      requestAnimationFrame(this.#tick);
    }
    this.#update();
  };

  #update() {
    const { t, playing } = store.state;
    this.style.setProperty('--t', t);
    this.#els.track.setAttribute('aria-valuenow', Math.round(t * 1000));
    this.#els.track.setAttribute('aria-valuetext', formatYear(tToYear(t)));
    this.#els.play.setAttribute('aria-pressed', String(playing));
    this.#els.play.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    this.#updateSpanBar();
  }

  // Show the lifetime of the hovered long event, or else the selected one.
  #updateSpanBar() {
    const { hoveredId, selectedId } = store.state;
    const e = [hoveredId, selectedId].map((id) => this.#byId.get(id)).find((x) => x?.isSpan);
    const bar = this.#els.spanBar;
    bar.classList.toggle('timeline__span-bar--open', !!e);
    if (!e) return;
    bar.dataset.kind = e.kind;
    bar.style.setProperty('--from', e.t);
    bar.style.setProperty('--to', e.tEnd);
    const years = e.end - e.year;
    bar.firstElementChild.textContent = `${e.title} · ${years.toLocaleString('en-US')} years`;
  }

  #togglePlay() {
    const { playing, t } = store.state;
    if (!playing && t >= 1) store.set({ t: 0 });
    store.set({ playing: !playing });
  }

  #tick = (now) => {
    if (!store.state.playing) return;
    const dt = Math.min(0.1, (now - this.#lastFrame) / 1000);
    this.#lastFrame = now;
    const rate = parseFloat(getComputedStyle(this).getPropertyValue('--history-play-rate')) || 0.008;
    const t = store.state.t + rate * store.state.speed * dt;
    if (t >= 1) return store.set({ t: 1, playing: false });
    store.set({ t });
    requestAnimationFrame(this.#tick);
  };

  #tFromPointer(ev) {
    const r = this.#els.track.getBoundingClientRect();
    return Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width));
  }

  #onPointerDown = (ev) => {
    this.#dragging = true;
    this.#els.track.setPointerCapture(ev.pointerId);
    this.classList.add('timeline--dragging');
    store.set({ playing: false, t: this.#tFromPointer(ev) });
  };

  #onPointerMove = (ev) => {
    if (this.#dragging) store.set({ t: this.#tFromPointer(ev) });
  };

  #onPointerUp = () => {
    this.#dragging = false;
    this.classList.remove('timeline--dragging');
  };

  #onKey = (ev) => {
    const step = ev.shiftKey ? 0.02 : 0.002;
    const moves = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step };
    if (ev.key in moves) {
      store.set({ playing: false, t: Math.min(1, Math.max(0, store.state.t + moves[ev.key])) });
    } else if (ev.key === 'Home') {
      store.set({ playing: false, t: 0 });
    } else if (ev.key === 'End') {
      store.set({ playing: false, t: 1 });
    } else return;
    ev.preventDefault();
  };

  // Space toggles play anywhere, unless a control that uses Space has focus.
  #onGlobalKey = (ev) => {
    if (ev.key !== ' ' || ev.target.closest?.('button, select, input, textarea, a, summary')) return;
    ev.preventDefault();
    this.#togglePlay();
  };
}

customElements.define('historia-timeline', HistoriaTimeline);
