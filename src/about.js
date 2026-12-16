// About page (/about.html). Loads its styles and marks the section in view
// in the table of contents.
import './styles/main.css';
import './styles/about.css';

const links = [...document.querySelectorAll('.toc__link')];
const byId = new Map(links.map((a) => [a.hash.slice(1), a]));
const targets = [...byId.keys()].map((id) => document.getElementById(id)).filter(Boolean);
const visible = new Set();

const update = () => {
  // The first target (in page order) that is on screen wins.
  const current = targets.find((t) => visible.has(t));
  if (!current) return;
  for (const a of links) a.classList.toggle('toc__link--current', a === byId.get(current.id));
};

const observer = new IntersectionObserver(
  (entries) => {
    for (const e of entries) e.isIntersecting ? visible.add(e.target) : visible.delete(e.target);
    update();
  },
  // A band across the upper part of the screen, below the sticky header.
  { rootMargin: '-15% 0px -55% 0px' },
);
for (const t of targets) observer.observe(t);
