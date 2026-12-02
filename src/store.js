// Tiny shared state. Components call store.set({...}) and listen for 'change'.
// event.detail.keys lists which keys changed.

import { yearToT } from './time-scale.js';

class Store extends EventTarget {
  #state;

  constructor(initial) {
    super();
    this.#state = { ...initial };
  }

  get state() {
    return this.#state;
  }

  set(patch) {
    const keys = Object.keys(patch).filter((k) => this.#state[k] !== patch[k]);
    if (!keys.length) return;
    this.#state = { ...this.#state, ...patch };
    this.dispatchEvent(new CustomEvent('change', { detail: { keys } }));
  }
}

export const store = new Store({
  t: yearToT(-2999), // start around 3000 BCE
  playing: false,
  speed: 1,
  selectedId: null,
  hoveredId: null,
});
