// Design spec page (/design.html). Draws type, color, components and every
// token with the app's own stylesheets. Token tables are parsed from
// tokens.css itself, so new tokens appear here without touching this file.
import './styles/main.css';
import './styles/design.css';
import tokensSource from './styles/tokens.css?raw';
import { KINDS } from './events.js';

const root = document.documentElement;
const $ = (sel) => document.querySelector(sel);
const computed = (name) => getComputedStyle(root).getPropertyValue(name).trim();
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ── Fonts ────────────────────────────────────────────────────────────
// Display candidates. `settings` = font-variation-settings, for fonts with extra axes.
const DISPLAY_CANDIDATES = [
  { label: 'Newsreader', value: '"Newsreader", var(--font-serif)', settings: 'normal', note: 'current: editorial, optical sizes' },
  { label: 'System serif', value: 'var(--font-serif)', settings: 'normal', note: 'fallback' },
];

const uniqueBy = (list, key) => [...new Map(list.map((x) => [x[key], x])).values()];

const FONT_OPTIONS = {
  '--font-display': uniqueBy(DISPLAY_CANDIDATES, 'value').map((c) => ({ label: c.label, value: c.value })),
  '--font-sans': [], // filled from SANS_CANDIDATES below
};

const SANS_STACK = 'ui-sans-serif, system-ui, sans-serif';
const SANS_CANDIDATES = [
  { label: 'Libre Franklin', value: `"Libre Franklin", ${SANS_STACK}`, note: 'current: newspaper classic, Franklin Gothic, c. 1902' },
  { label: 'System UI', value: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif', note: 'fallback' },
];
FONT_OPTIONS['--font-sans'] = SANS_CANDIDATES.map(({ label, value }) => ({ label, value }));

const STORAGE_KEY = 'historrery:design-fonts';
const picker = $('.font-picker');

function setupFontPicker() {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  for (const select of picker.querySelectorAll('.font-picker__select')) {
    const options = FONT_OPTIONS[select.name];
    select.innerHTML = `<option value="">From tokens.css</option>` +
      options.map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('');
    select.value = saved[select.name] ?? '';
  }
  applyFonts();
  picker.addEventListener('change', applyFonts);
  picker.addEventListener('reset', () => setTimeout(applyFonts));
}

function applyFonts() {
  const picks = {};
  for (const select of picker.querySelectorAll('.font-picker__select')) {
    if (select.value) {
      root.style.setProperty(select.name, select.value);
      picks[select.name] = select.value;
    } else {
      root.style.removeProperty(select.name);
    }
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(picks));
  refreshTokenValues();
}

// ── Years: every display candidate on the numbers that matter ───────
const YEARS = ['1453', '3000 BCE', '476 CE', '1066', '1789', '2026'];

function renderYears() {
  $('.years').innerHTML = DISPLAY_CANDIDATES.map((c) => `
    <article class="year-sample" data-font='${c.value}' data-settings='${c.settings}'>
      <header class="year-sample__head">
        <h3 class="year-sample__name">${esc(c.label)}</h3>
        <span class="year-sample__note">${esc(c.note)}</span>
      </header>
      <p class="year-sample__hero">${YEARS[0]}</p>
      <p class="year-sample__row">${YEARS.slice(1).join(' · ')}</p>
      <p class="year-sample__title">Fall of Constantinople</p>
      <p class="year-sample__small">Byzantine Empire · Kingdom of Kongo · Đại Việt</p>
      <p class="year-sample__small year-sample__small--caps">Ottoman Empire · Han Dynasty</p>
    </article>`).join('');
  for (const el of document.querySelectorAll('.year-sample')) {
    el.style.setProperty('--sample-font', el.dataset.font);
    el.style.setProperty('--sample-settings', el.dataset.settings);
  }
}

// ── Sans: each candidate on real UI text, under the display headline ──
function renderSans() {
  const legend = KINDS.map((k) => `<li class="legend__kind" data-kind="${k.id}">${k.label}</li>`).join('');
  $('.sans-grid').innerHTML = SANS_CANDIDATES.map((c) => `
    <article class="sans-sample" data-font='${c.value}'>
      <header class="year-sample__head">
        <h3 class="year-sample__name">${esc(c.label)}</h3>
        <span class="year-sample__note">${esc(c.note)}</span>
      </header>
      <p class="shelf__kicker"><span class="chip" data-kind="conflict">Siege</span><span>1453 · Istanbul</span></p>
      <p class="shelf__title">Fall of Constantinople</p>
      <p class="shelf__intro">The Ottoman army under Mehmed II took the city after a 53-day siege, ending the Byzantine Empire, which had lasted more than a thousand years.</p>
      <dl class="shelf__facts">
        <dt class="shelf__fact-label">Date</dt><dd class="shelf__fact-value">6 April – 29 May 1453</dd>
        <dt class="shelf__fact-label">Deaths</dt><dd class="shelf__fact-value">4,000–18,000</dd>
      </dl>
      <ul class="legend__kinds legend">${legend}</ul>
      <p class="sans-sample__ticks">10,000 BCE · 3000 BCE · 476 CE · 1290 · 1810 · 2000</p>
    </article>`).join('');
  for (const el of document.querySelectorAll('.sans-sample')) el.style.setProperty('--sample-font', el.dataset.font);
}

// ── Type roles: real component classes, with where they're used ──────
function renderRoles() {
  const roles = [
    { name: 'Wordmark', token: '--font-display', where: '.wordmark',
      html: `<p class="wordmark">hist<span class="wordmark__seam">·</span>orrery</p>` },
    { name: 'Year readout', token: '--font-display', where: '.readout__year',
      html: `<div class="readout readout--static"><div class="readout__year">476 <span class="readout__era">CE</span></div><div class="readout__meta">±60 years · 87 events · 214 territories</div></div>` },
    { name: 'Shelf title', token: '--font-display', where: '.shelf__title',
      html: `<h3 class="shelf__title">Fall of Constantinople</h3>` },
    { name: 'Map label', token: '--font-display, small caps', where: '.map__territory-label',
      html: mapLabelSvg(['Byzantine Empire', 'Ottoman Empire', 'Đại Việt']) },
    { name: 'Body', token: '--font-sans', where: 'body, .shelf__intro',
      html: `<p class="shelf__intro">The Ottoman army under Mehmed II took Constantinople after a 53-day siege, ending the Byzantine Empire, which had lasted more than a thousand years.</p>` },
    { name: 'UI and small print', token: '--font-sans', where: '.shelf__facts, .legend, ticks',
      html: `<p class="shelf__kicker"><span class="chip" data-kind="conflict">Siege</span><span>29 May 1453 · Constantinople</span></p>` },
  ];
  $('.roles').innerHTML = roles.map((r) => `
    <article class="role">
      <div class="role__meta">
        <h3 class="role__name">${r.name}</h3>
        <code class="role__token">${r.token}</code>
        <code class="role__where">${esc(r.where)}</code>
      </div>
      <div class="role__sample">${r.html}</div>
    </article>`).join('');
}

// SVG at the map's on-screen scale (viewBox units ≈ 1.15 px at a typical width).
function mapLabelSvg(names) {
  const rows = names.map((n, i) => `<text class="map__territory-label" x="70" y="${12 + i * 14}">${esc(n)}</text>`).join('');
  return `<svg class="specimen-map specimen-map--labels" viewBox="0 0 140 ${names.length * 14 + 4}" aria-hidden="true">
    <rect class="map__sphere" width="140" height="${names.length * 14 + 4}"></rect>${rows}</svg>`;
}

// ── Type scale ───────────────────────────────────────────────────────
function renderScale(tokens) {
  const sizes = tokens.filter((t) => t.name.startsWith('--text-'));
  $('.scale').innerHTML = sizes.map((t) => `
    <div class="scale__row" data-token="${t.name}">
      <code class="scale__token">${t.name}</code>
      <span class="scale__value" data-value="${t.name}"></span>
      <span class="scale__sample scale__sample--sans">Meanwhile, elsewhere</span>
      <span class="scale__sample scale__sample--display">Meanwhile, elsewhere</span>
    </div>`).join('');
  for (const row of document.querySelectorAll('.scale__row')) {
    row.style.setProperty('--sample-size', `var(${row.dataset.token})`);
  }
}

// ── Color ────────────────────────────────────────────────────────────
const isColor = (name) => /^--(color|kind|territory-\d)/.test(name);

function renderPalette(tokens) {
  const groups = [
    { title: 'Surfaces and map', test: (n) => /^--color-(bg|surface|ocean|land|graticule|line|density)/.test(n) },
    { title: 'Text and accent', test: (n) => /^--color-(text|accent)/.test(n) },
    { title: 'Kinds (bubbles, chips, legend)', test: (n) => n.startsWith('--kind-') },
    { title: 'Territory hues', test: (n) => /^--territory-\d$/.test(n) },
  ];
  $('.palette').innerHTML = groups.map((g) => `
    <div class="palette__group">
      <h3 class="spec__subheading">${g.title}</h3>
      <ul class="palette__swatches">
        ${tokens.filter((t) => isColor(t.name) && g.test(t.name)).map((t) => `
          <li class="swatch" data-token="${t.name}">
            <span class="swatch__chip"></span>
            <code class="swatch__name">${t.name.replace(/^--/, '')}</code>
            <span class="swatch__value" data-value="${t.name}"></span>
          </li>`).join('')}
      </ul>
    </div>`).join('');
  for (const el of document.querySelectorAll('.swatch')) el.style.setProperty('--swatch', `var(${el.dataset.token})`);
}

// ── Components ───────────────────────────────────────────────────────
function renderSpecimens() {
  const kindChips = KINDS.map((k) => `<span class="chip" data-kind="${k.id}">${k.label}</span>`).join('');
  const hueChips = [0, 1, 2, 3, 4, 5, 6, 7].map((h) => `<span class="chip" data-hue="${h}">Territory ${h}</span>`).join('');

  // Bubbles: each kind at low, mid and top rank, plus a span, at map scale.
  const ranks = [0, 0.5, 1];
  const bubbles = KINDS.map((k, row) => ranks.map((rank, col) =>
    `<g class="bubble" data-kind="${k.id}" data-rank="${rank}"><circle class="bubble__dot" cx="${16 + col * 22}" cy="${14 + row * 22}" r="5"></circle></g>`
  ).join('') + `<g class="bubble bubble--span" data-kind="${k.id}" data-rank="1" data-duration="1" data-progress="0.5"><circle class="bubble__dot" cx="${16 + 3 * 22 + 6}" cy="${14 + row * 22}" r="5"></circle></g>`
  + `<g class="bubble bubble--selected" data-kind="${k.id}" data-rank="0.5"><circle class="bubble__dot" cx="${16 + 4 * 22 + 12}" cy="${14 + row * 22}" r="5"></circle></g>`).join('');

  const territories = [0, 1, 2, 3].map((h) =>
    `<path class="territory${h === 2 ? ' territory--selected' : ''}" data-hue="${h}" d="M${10 + h * 34} 12 l26 -4 l4 22 l-22 6 z"></path>`).join('');

  const specimens = [
    { name: 'Chips', block: '.chip', html: `<div class="specimen__row">${kindChips}</div><div class="specimen__row">${hueChips}</div>` },
    { name: 'Legend and view switch', block: '.legend, .view-switch', html: `
      <div class="legend">
        <fieldset class="view-switch">
          <legend class="view-switch__legend">Show</legend>
          ${['Events', 'Both', 'Territories'].map((v, i) => `<label class="view-switch__option"><input class="view-switch__input" type="radio" name="spec-view" ${i === 1 ? 'checked' : ''}><span class="view-switch__label">${v}</span></label>`).join('')}
        </fieldset>
        <ul class="legend__kinds">${KINDS.map((k) => `<li class="legend__kind" data-kind="${k.id}">${k.label}</li>`).join('')}</ul>
      </div>` },
    { name: 'Bubbles', block: '.bubble', note: 'Rank 0 · 0.5 · 1, a long event mid-life, selected. Map scale.', html: `
      <svg class="specimen-map specimen-map--bubbles" viewBox="0 0 140 ${KINDS.length * 22 + 6}" aria-hidden="true">
        <rect class="map__sphere" width="140" height="${KINDS.length * 22 + 6}"></rect>${bubbles}</svg>` },
    { name: 'Territories', block: '.territory', note: 'Hues 0–3, the third selected. Map scale.', html: `
      <svg class="specimen-map specimen-map--territories" viewBox="0 0 150 46" aria-hidden="true">
        <rect class="map__sphere" width="150" height="46"></rect>${territories}</svg>` },
    { name: 'Tooltip', block: '.tooltip', html: `
      <div class="specimen__row">
        <div class="tooltip tooltip--open tooltip--static" data-kind="conflict"><strong class="tooltip__title">Fall of Constantinople</strong><span class="tooltip__meta">1453 · Siege</span></div>
        <div class="tooltip tooltip--open tooltip--static" data-hue="5"><strong class="tooltip__title">Ottoman Empire</strong><span class="tooltip__meta">1299–1922 · Territory</span></div>
      </div>` },
    { name: 'Shelf', block: '.shelf', html: `
      <div class="shelf__panel shelf__panel--static">
        <div class="shelf__body">
          <p class="shelf__kicker"><span class="chip" data-kind="conflict">Siege</span><span>1453 · Istanbul</span></p>
          <h3 class="shelf__title">Fall of Constantinople</h3>
          <p class="shelf__summary">Capture of the Byzantine capital by the Ottoman Empire.</p>
          <div class="shelf__intro"><p>The Fall of Constantinople was the capture of the capital of the Byzantine Empire by the Ottoman Empire. The city was captured on 29 May 1453 as part of the culmination of a 53-day siege.</p></div>
          <p class="shelf__credit">From <a href="#">Wikipedia</a>, CC BY-SA 4.0</p>
          <dl class="shelf__facts">
            <dt class="shelf__fact-label">Date</dt><dd class="shelf__fact-value">6 April – 29 May 1453</dd>
            <dt class="shelf__fact-label">Part of</dt><dd class="shelf__fact-value"><ul class="fact-list"><li class="fact-list__item"><button class="fact-list__link" type="button">Byzantine–Ottoman wars</button></li><li class="fact-list__item fact-list__item--more">2 more</li></ul></dd>
          </dl>
          <p class="shelf__links"><a class="shelf__link" href="#">Wikipedia</a><a class="shelf__link" href="#">Wikidata</a></p>
          <h4 class="shelf__subhead">Meanwhile, elsewhere</h4>
          <ul class="meanwhile">
            <li class="meanwhile__item"><button class="meanwhile__button" type="button" data-kind="culture"><span class="meanwhile__title">Gutenberg Bible printed</span><span class="meanwhile__date">1455</span></button></li>
            <li class="meanwhile__item"><button class="meanwhile__button" type="button" data-kind="civilization"><span class="meanwhile__title">Inca Empire</span><span class="meanwhile__date">1438–1533</span></button></li>
          </ul>
        </div>
      </div>` },
    { name: 'Keys', block: 'kbd', html: `<p>Press <kbd>Space</kbd> to play, <kbd>+</kbd> <kbd>−</kbd> to zoom.</p>` },
  ];

  $('.specimens').innerHTML = specimens.map((s) => `
    <article class="specimen">
      <header class="specimen__head">
        <h3 class="specimen__name">${s.name}</h3>
        <code class="specimen__block">${esc(s.block)}</code>
        ${s.note ? `<p class="specimen__note">${s.note}</p>` : ''}
      </header>
      <div class="specimen__stage">${s.html}</div>
    </article>`).join('');

  for (const g of document.querySelectorAll('.specimen .bubble')) {
    g.style.setProperty('--rank', g.dataset.rank);
    if (g.dataset.duration) g.style.setProperty('--duration', g.dataset.duration);
    if (g.dataset.progress) g.style.setProperty('--progress', g.dataset.progress);
  }
}

// ── All tokens, parsed from tokens.css ───────────────────────────────
// Sections are `/* ── Name ── */` comments; a token's note is its trailing comment.
function parseTokens(source) {
  const lightRoot = source.split(/@media/)[0];
  const sections = [];
  let current = { title: 'Base', notes: [], tokens: [] };
  for (const line of lightRoot.split('\n')) {
    const heading = line.match(/\/\*\s*──\s*(.+?)\s*─+/);
    const token = line.match(/^\s*(--[\w-]+)\s*:\s*([^;]+);\s*(?:\/\*\s*(.*?)\s*\*\/)?/);
    const comment = line.match(/^\s*\/\*\s*(.*?)\s*\*\/\s*$/);
    if (heading) {
      if (current.tokens.length) sections.push(current);
      current = { title: heading[1], notes: [], tokens: [] };
    } else if (token) {
      current.tokens.push({ name: token[1], source: token[2].trim(), note: token[3] || '' });
    } else if (comment) {
      current.notes.push(comment[1]);
    }
  }
  if (current.tokens.length) sections.push(current);
  return sections;
}

function previewKind(name) {
  if (isColor(name)) return 'color';
  if (name.startsWith('--font-')) return 'font';
  if (name.startsWith('--text-')) return 'text';
  if (name.startsWith('--radius-')) return 'radius';
  if (name.startsWith('--shadow-')) return 'shadow';
  if (name.startsWith('--ease-')) return 'ease';
  return null;
}

function easeSvg(value) {
  const m = value.match(/cubic-bezier\(([^)]+)\)/);
  if (!m) return '';
  const [x1, y1, x2, y2] = m[1].split(',').map(Number);
  const p = (x, y) => `${(x * 40).toFixed(1)} ${(40 - y * 40).toFixed(1)}`;
  return `<svg class="token__ease" viewBox="-2 -2 44 44" aria-hidden="true"><path d="M${p(0, 0)} C${p(x1, y1)} ${p(x2, y2)} ${p(1, 1)}"></path></svg>`;
}

function renderTokens(sections) {
  $('.token-groups').innerHTML = sections.map((s) => `
    <section class="token-group">
      <h3 class="spec__subheading">${esc(s.title)}</h3>
      ${s.notes.map((n) => `<p class="token-group__note">${esc(n)}</p>`).join('')}
      <table class="token-table">
        <tbody>
          ${s.tokens.map((t) => {
            const kind = previewKind(t.name);
            return `<tr class="token" data-token="${t.name}">
              <td class="token__preview">${kind === 'ease' ? easeSvg(t.source) : kind ? `<span class="token__sample token__sample--${kind}">${kind === 'font' ? 'Aa' : kind === 'text' ? 'Ag' : ''}</span>` : ''}</td>
              <th class="token__name" scope="row"><code>${t.name}</code></th>
              <td class="token__value"><code data-value="${t.name}"></code></td>
              <td class="token__note">${esc(t.note)}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </section>`).join('');
  for (const row of document.querySelectorAll('.token')) row.style.setProperty('--preview', `var(${row.dataset.token})`);
}

// Live values: computed, so they follow dark mode and the font picker.
function refreshTokenValues() {
  for (const el of document.querySelectorAll('[data-value]')) el.textContent = computed(el.dataset.value);
}

const sections = parseTokens(tokensSource);
const allTokens = sections.flatMap((s) => s.tokens);
renderYears();
renderSans();
renderRoles();
renderScale(allTokens);
renderPalette(allTokens);
renderSpecimens();
renderTokens(sections);
setupFontPicker();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', refreshTokenValues);
