import './styles/main.css';
import './components/historia-map.js';
import './components/historia-timeline.js';
import './components/historia-shelf.js';
import { loadEvents } from './events.js';

const [events, territories] = await Promise.all([
  loadEvents(),
  fetch('/data/territories.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
]);

for (const el of document.querySelectorAll('historia-map, historia-timeline, historia-shelf')) {
  el.events = events;
}
if (territories) document.querySelector('historia-map').territories = territories;

document.querySelector('.event-count').textContent = events.length.toLocaleString('en-US');
document.documentElement.toggleAttribute('data-loading', false);
