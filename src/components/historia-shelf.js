// <historia-shelf>: detail view for the selected event.
// Uses a non-modal <dialog> so the user can keep scrubbing while it's open.

import { store } from '../store.js';
import { KINDS, cssNumber, dateLabel, distanceKm, eventsInWindow, longDateLabel } from '../events.js';
import { loadDetails } from '../details.js';

const kindLabel = Object.fromEntries(KINDS.map((k) => [k.id, k.label]));

const thumb = (url) => (url ? `${url}${url.includes('?') ? '&' : '?'}width=640` : null);

// Rows of connections from Wikidata, in display order: label → relation keys.
const FACTS = [
  ['Part of', ['conflict', 'partOf']],
  ['Caused by', ['immediateCause', 'cause']],
  ['Led to', ['effect']],
  ['Participants', ['participant']],
  ['Preceded by', ['follows', 'replaces']],
  ['Followed by', ['followedBy', 'replacedBy']],
  ['Includes', ['hasPart', 'significantEvent']],
];
const FACT_MAX = 6; // items shown per row before "+N more"

const formatCount = ({ low, high }) => {
  const f = (n) => n.toLocaleString('en');
  return low === high ? f(low) : `${f(low)}–${f(high)}`;
};

class HistoriaShelf extends HTMLElement {
  #events = [];
  #byId = new Map();
  #dialog;
  #renders = 0; // ignores details that arrive after another event was opened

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
        <div class="shelf-details" hidden></div>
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
      chip.textContent = e.type ?? kindLabel[e.kind];
      chip.dataset.kind = e.kind;
    }
    this.#dialog.querySelector('.link-wikipedia')?.setAttribute('href', e.source.wikipedia);
    this.#dialog.querySelector('.link-wikidata')?.setAttribute('href', e.source.wikidata);
    this.#dialog.querySelector('.shelf-date').textContent = longDateLabel(e);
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

    const render = ++this.#renders;
    loadDetails(e.id).then((d) => {
      if (d && render === this.#renders) this.#renderDetails(e, d);
    });
  }

  /** Wikipedia intro, then facts (deaths, connections). Text goes in via textContent. */
  #renderDetails(e, d) {
    const box = this.#dialog.querySelector('.shelf-details');
    if (d.intro) {
      const intro = document.createElement('div');
      intro.className = 'shelf-intro';
      for (const para of d.intro.split(/\n+/)) {
        const p = document.createElement('p');
        p.textContent = para;
        intro.append(p);
      }
      const credit = document.createElement('p');
      credit.className = 'shelf-credit';
      credit.innerHTML = `From <a class="credit-article" target="_blank" rel="noopener">Wikipedia</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>`;
      credit.querySelector('.credit-article').href = e.source.wikipedia;
      intro.append(credit);
      box.append(intro);
    }

    const dl = document.createElement('dl');
    dl.className = 'shelf-facts';
    const row = (label, ...values) => {
      const dt = document.createElement('dt');
      dt.textContent = label;
      const dd = document.createElement('dd');
      dd.append(...values);
      dl.append(dt, dd);
    };
    if (d.deaths) row('Deaths', formatCount(d.deaths));
    if (d.casualties) row('Casualties', formatCount(d.casualties));
    for (const [label, keys] of FACTS) {
      const seen = new Set([e.id]);
      const items = keys.flatMap((k) => d.rel?.[k] ?? []).filter((x) => (this.#byId.has(x.id) || x.label) && !seen.has(x.id) && seen.add(x.id));
      if (!items.length) continue;
      // Events we have come first, as links; the rest are plain names.
      items.sort((a, b) => this.#byId.has(b.id) - this.#byId.has(a.id));
      const ul = document.createElement('ul');
      ul.className = 'fact-list';
      for (const x of items.slice(0, FACT_MAX)) {
        const li = document.createElement('li');
        const ours = this.#byId.get(x.id);
        if (ours) {
          li.innerHTML = `<button type="button" class="fact-link"></button>`;
          li.firstChild.dataset.id = x.id;
          li.firstChild.textContent = ours.title;
        } else li.textContent = x.label ?? x.id;
        ul.append(li);
      }
      if (items.length > FACT_MAX) {
        const li = document.createElement('li');
        li.className = 'fact-more';
        li.textContent = `+${items.length - FACT_MAX} more`;
        ul.append(li);
      }
      row(label, ul);
    }
    if (dl.children.length) box.append(dl);
    box.hidden = !box.children.length;
  }

  #onClick = (ev) => {
    if (ev.target.closest('.shelf-close')) return store.set({ selectedId: null });
    const pick = ev.target.closest('[data-id]');
    if (pick) store.set({ selectedId: pick.dataset.id });
  };
}

customElements.define('historia-shelf', HistoriaShelf);
