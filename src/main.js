import './styles/main.css';
import './components/historia-map.js';
import './components/historia-timeline.js';
import './components/historia-shelf.js';
import { loadEvents } from './events.js';
import { loadTerritories, territoryEntries } from './territories.js';

const map = document.querySelector('historia-map');
const timeline = document.querySelector('historia-timeline');
const shelf = document.querySelector('historia-shelf');

// Events first: the map, timeline and shelf work as soon as they arrive.
const events = await loadEvents();
for (const el of [map, timeline, shelf]) el.events = events;
document.querySelector('.site-header__count').textContent = events.length.toLocaleString('en-US');
map.classList.remove('map--loading');

// Territories follow without blocking anything: right away when the map's
// view shows them, otherwise when the browser is idle (so switching views
// later is usually instant), or at once if the viewer switches first.
let territoriesRequested = false;
async function loadTerritoryLayer() {
  if (territoriesRequested) return;
  territoriesRequested = true;
  const territories = await loadTerritories();
  if (!territories) {
    map.territoriesFailed();
    return;
  }
  // Every territory is selectable: linked ones open their event, the rest
  // open an event-shaped territory entry (id "T<index>").
  const { selectIds, entries } = territoryEntries(territories, events);
  map.territories = { ...territories, selectIds };
  timeline.extraEntries = entries;
  shelf.extraEntries = entries;
}

if (map.showsTerritories) loadTerritoryLayer();
else {
  map.addEventListener('historia-territories-wanted', loadTerritoryLayer, { once: true });
  const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 2000));
  idle(loadTerritoryLayer, { timeout: 5000 });
}
