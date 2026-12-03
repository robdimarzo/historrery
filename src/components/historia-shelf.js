// <historia-shelf>: detail view for the selected event.
// Uses a non-modal <dialog> so the user can keep scrubbing while it's open.

import { store } from '../store.js';
import { KINDS, cssNumber, dateLabel, distanceKm, eventsInWindow } from '../events.js';

const kindLabel = Object.fromEntries(KINDS.map((k) => [k.id, k.label]));

const thumb = (url) => (url ? `${url}${url.includes('?') ? '&' : '?'}width=640` : null);

class HistoriaShelf extends HTMLElement {
  #events = [];
  #byId = new Map();
  #dialog;

  set events(list) {
    this.#events = list;
    for (const e of list) this.#byId.set(e.id, e);
  }

  /** Territory entries: selectable, but not listed under "Meanwhile". */
  set extraEntries(list) {
    for (const e of list) this.#byId.set(e.id, e);
  }

  connectedCallback() {
    this.innerHTML = `<dialog class="shelf" aria-labelledby="shelf-title"></dialog>`;
    this.#dialog = this.querySelector('dialog');
    this.#dialog.addEventListener('click', this.#onClick);
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && store.state.selectedId) store.set({ selectedId: null });
    });
    store.addEventListener('change', (ev) => {
      if (ev.detail.keys.includes('selectedId')) this.#swap();
    });
  }

  #swap() {
    const update = () => this.#render();
    if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.startViewTransition(update);
    } else update();
  }

  #render() {
    const e = this.#byId.get(store.state.selectedId);
    if (!e) {
      this.#dialog.close();
      this.toggleAttribute('data-open', false);
      return;
    }

    // "Meanwhile, elsewhere": notable events in the same time window, far away.
    // For long events, look around their midpoint rather than their start.
    const half = cssNumber(this, '--history-window', 0.014);
    const at = e.isSpan ? (e.t + e.tEnd) / 2 : e.t;
    const meanwhile = eventsInWindow(this.#events, at, half, { max: 200, regionReserve: 1 })
      .map((v) => v.event)
      .filter((o) => o.id !== e.id && distanceKm(o, e) > 1500)
      .slice(0, 5);

    const img = thumb(e.image);
    this.#dialog.innerHTML = `
      <button class="shelf-close" type="button" aria-label="Close">×</button>
      ${img ? `<img class="shelf-image" src="${img}" alt="" loading="lazy">` : ''}
      <div class="shelf-body">
        <p class="shelf-kicker"><span class="chip"></span><span class="shelf-date"></span></p>
        <h2 id="shelf-title" class="shelf-title"></h2>
        <p class="shelf-summary"></p>
        <p class="shelf-links">
          ${e.source.wikipedia ? `<a class="link-wikipedia" target="_blank" rel="noopener">Wikipedia ↗</a>` : ''}
          ${e.source.wikidata ? `<a class="link-wikidata" target="_blank" rel="noopener">Wikidata ↗</a>` : ''}
        </p>
        ${e.isTerritory ? `<p class="shelf-source">Territory and borders from Cliopatria (Seshat Global History Databank)</p>` : ''}
        ${meanwhile.length ? `<h3 class="shelf-subhead">Meanwhile, elsewhere</h3><ul class="meanwhile"></ul>` : ''}
      </div>
    `;
    // Text from the dataset goes in via textContent, never as HTML.
    const chip = this.#dialog.querySelector('.chip');
    if (e.isTerritory) {
      chip.textContent = 'Territory';
      chip.dataset.hue = e.hue;
    } else {
      chip.textContent = kindLabel[e.kind];
      chip.dataset.kind = e.kind;
    }
    this.#dialog.querySelector('.link-wikipedia')?.setAttribute('href', e.source.wikipedia);
    this.#dialog.querySelector('.link-wikidata')?.setAttribute('href', e.source.wikidata);
    this.#dialog.querySelector('.shelf-date').textContent = e.isSpan
      ? `${dateLabel(e)} · ${(e.end - e.year).toLocaleString('en-US')} years`
      : dateLabel(e);
    this.#dialog.querySelector('.shelf-title').textContent = e.title;
    this.#dialog.querySelector('.shelf-summary').textContent = e.summary ?? '';
    const list = this.#dialog.querySelector('.meanwhile');
    for (const o of meanwhile) {
      const li = document.createElement('li');
      li.innerHTML = `<button type="button" data-id="${o.id}" data-kind="${o.kind}"><span class="mw-title"></span><span class="mw-date"></span></button>`;
      li.querySelector('.mw-title').textContent = o.title;
      li.querySelector('.mw-date').textContent = dateLabel(o);
      list.append(li);
    }

    this.toggleAttribute('data-open', true);
    if (!this.#dialog.open) this.#dialog.show();
  }

  #onClick = (ev) => {
    if (ev.target.closest('.shelf-close')) return store.set({ selectedId: null });
    const pick = ev.target.closest('[data-id]');
    if (pick) store.set({ selectedId: pick.dataset.id });
  };
}

customElements.define('historia-shelf', HistoriaShelf);
