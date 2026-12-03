import './styles/main.css';
import './components/historia-map.js';
import './components/historia-timeline.js';
import './components/historia-shelf.js';
import { loadEvents } from './events.js';
import { loadTerritories, territoryEntries } from './territories.js';

const [events, territories] = await Promise.all([loadEvents(), loadTerritories()]);

const map = document.querySelector('historia-map');
const timeline = document.querySelector('historia-timeline');
const shelf = document.querySelector('historia-shelf');

for (const el of [map, timeline, shelf]) el.events = events;

if (territories) {
  // Every territory is selectable: linked ones open their event, the rest
  // open an event-shaped territory entry (id "T<index>").
  const { selectIds, entries } = territoryEntries(territories, events);
  map.territories = { ...territories, selectIds };
  timeline.extraEntries = entries;
  shelf.extraEntries = entries;
}

document.querySelector('.event-count').textContent = events.length.toLocaleString('en-US');
document.documentElement.toggleAttribute('data-loading', false);
