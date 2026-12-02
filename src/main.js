import './styles/main.css';
import './components/historia-map.js';
import './components/historia-timeline.js';
import './components/historia-shelf.js';
import { loadEvents } from './events.js';

const events = await loadEvents();

for (const el of document.querySelectorAll('historia-map, historia-timeline, historia-shelf')) {
  el.events = events;
}
document.querySelector('.event-count').textContent = events.length.toLocaleString('en-US');
document.documentElement.toggleAttribute('data-loading', false);
