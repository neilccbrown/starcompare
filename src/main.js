import { boundsFromAverage, boundsFromCounts } from './score.js';
import { renderCharts } from './charts.js';

const items = [...document.querySelectorAll('[data-item]')];
const verdict = document.getElementById('verdict');
const charts = document.getElementById('charts');

// "." or "," followed by exactly three digits groups thousands ("4,500" and "4.500" are 4500).
// With a K suffix, a number written that way is still grouped ("4.500K" = 4.5 million);
// otherwise a single separator is a decimal mark ("4,5K" and "4.6K" = 4500 and 4600).
// Digit-string maths avoids float error. Returns NaN for anything not a whole number.
function parseCount(text) {
  const t = text.replace(/\s+/g, '');
  const grouped = /^(\d+|\d{1,3}([.,]\d{3})+)$/;
  const k = /^(.*?)k$/i.exec(t);
  if (!k) return grouped.test(t) ? Number(t.replace(/[.,]/g, '')) : NaN;
  const n = k[1];
  if (grouped.test(n)) return Number(n.replace(/[.,]/g, '')) * 1000;
  const d = /^(\d+)[.,](\d+)$/.exec(n);
  if (!d || (d[2].length > 3 && /[1-9]/.test(d[2].slice(3)))) return NaN;
  return Number(d[1]) * 1000 + Number(d[2].padEnd(3, '0').slice(0, 3));
}

// Returns { avg, count, lo, hi } for an item in its current mode, or null if the input is not usable.
function read(item) {
  if (item.dataset.mode === 'full') {
    const counts = [1, 2, 3, 4, 5].map((k) => {
      const text = item.querySelector(`[data-star="${k}"]`).value;
      return text.trim() === '' ? 0 : parseCount(text);
    });
    return counts.every(Number.isInteger) ? boundsFromCounts(counts) : null;
  }
  const avg = parseFloat(item.querySelector('[data-avg]').value);
  const count = parseCount(item.querySelector('[data-count]').value);
  if (!(avg >= 1 && avg <= 5) || !Number.isInteger(count) || count < 1) return null;
  return boundsFromAverage(avg, count);
}

// The star glyph spans x 2.4..21.6 inside a 20.8-wide box (0.8 padding each side).
// Rating parts map onto the glyph itself, not the padded box, so 2.1 sits just inside star 3.
const PAD = 0.8, SPAN = 19.2, BOX = 20.8;
const fillPercent = (part) => (part <= 0 ? 0 : ((PAD + (part / 10) * SPAN) / BOX) * 100);
const STAR = 'M12 2.5l2.94 6.1 6.66.9-4.87 4.65 1.2 6.6L12 17.5l-5.93 3.25 1.2-6.6L2.4 9.5l6.66-.9z';
const starSvg = (cls, filled) =>
  `<svg class="${cls}" viewBox="1.6 1.5 20.8 20" aria-hidden="true"><path d="${STAR}"${filled ? '' : ' fill="none"'}/></svg>`;

// Ratings are handled as integer tenths (41 = 4.1) so no float error creeps in.
function parseTenths(text) {
  const m = /^\s*(\d+)(?:\.(\d*))?\s*$/.exec(text);
  if (!m) return null;
  return Number(m[1]) * 10 + Number((m[2] || '').slice(0, 1) || 0);
}
const formatTenths = (t) => `${Math.floor(t / 10)}.${t % 10}`;

function setupStars(item) {
  const input = item.querySelector('[data-avg]');
  const box = document.createElement('div');
  box.className = 'stars';
  box.setAttribute('aria-label', 'Tap a star to set the rating');
  for (let i = 0; i < 5; i++) {
    const star = document.createElement('span');
    star.className = 'star';
    star.innerHTML = starSvg('outline', false) + `<span class="fill current">${starSvg('solid', true)}</span><span class="fill hover">${starSvg('solid', true)}</span>`;
    box.append(star);
  }
  input.after(box);
  const stars = [...box.children];

  const paint = () => {
    const t = parseTenths(input.value);
    const valid = t !== null && t >= 10 && t <= 50;
    stars.forEach((star, i) => {
      const part = valid ? Math.max(0, Math.min(10, t - i * 10)) : 0;
      star.querySelector('.current').style.width = `${fillPercent(part)}%`;
    });
  };

  const tenthsAt = (clientX) => {
    // Pick the last star starting at or left of the pointer, so gaps and the ends clamp sensibly.
    let i = 0;
    stars.forEach((s, k) => {
      if (clientX >= s.getBoundingClientRect().left) i = k;
    });
    const r = stars[i].getBoundingClientRect();
    const frac = (((clientX - r.left) / r.width) * BOX - PAD) / SPAN * 10;
    // The minimum rating is 1.0 (a full first star); later stars start at their own 0.1 step.
    const part = i === 0 ? 10 : Math.ceil(frac);
    return i * 10 + Math.min(10, Math.max(i === 0 ? 10 : 1, part));
  };
  const tip = document.createElement('div');
  tip.className = 'tip';
  box.append(tip);
  const preview = (t, clientX) => {
    stars.forEach((star, i) => {
      const part = t === null ? 0 : Math.max(0, Math.min(10, t - i * 10));
      star.querySelector('.hover').style.width = `${fillPercent(part)}%`;
    });
    tip.hidden = t === null;
    if (t !== null) {
      tip.textContent = formatTenths(t);
      tip.style.left = `${clientX - box.getBoundingClientRect().left}px`;
    }
  };
  preview(null);

  let dragging = false;
  box.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dragging = true;
    box.setPointerCapture(e.pointerId);
    preview(tenthsAt(e.clientX), e.clientX);
  });
  box.addEventListener('pointermove', (e) => {
    // Mouse hover always previews; touch only previews while a finger is down.
    if (e.pointerType === 'touch' && !dragging) return;
    preview(tenthsAt(e.clientX), e.clientX);
  });
  box.addEventListener('pointerup', (e) => {
    if (!dragging) return;
    dragging = false;
    input.value = formatTenths(tenthsAt(e.clientX));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    if (e.pointerType !== 'mouse') preview(null);
    item.querySelector('[data-count]').focus();
  });
  box.addEventListener('pointercancel', () => {
    dragging = false;
    preview(null);
  });
  box.addEventListener('pointerleave', () => {
    if (!dragging) preview(null);
  });
  input.addEventListener('input', paint);
  paint();
}
items.forEach(setupStars);
items[0].querySelector('[data-avg]').focus();

// One selector switches both items between "Average" and "Full" input, so they are always
// compared on the same basis.
const tabs = [...document.querySelectorAll('[data-tab]')];
tabs.forEach((tab) =>
  tab.addEventListener('click', () => {
    tabs.forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
    items.forEach((item) => {
      item.dataset.mode = tab.dataset.tab;
      item.querySelectorAll('[data-panel]').forEach((p) => (p.hidden = p.dataset.panel !== tab.dataset.tab));
    });
    update();
    syncExample();
  })
);

// A higher average from few reviews loses to a slightly lower one backed by many.
const EXAMPLE = [{ avg: '4.8', count: '8' }, { avg: '4.4', count: '1.2K' }];
const EXAMPLE_FULL = [
  { 5: '7', 4: '1', 3: '', 2: '', 1: '' },
  { 5: '700', 4: '350', 3: '90', 2: '30', 1: '30' },
];
const exampleButton = document.getElementById('example');
let filling = false;
exampleButton.addEventListener('click', () => {
  filling = true;
  items.forEach((item, i) => {
    if (item.dataset.mode === 'full') {
      for (const k of [1, 2, 3, 4, 5]) item.querySelector(`[data-star="${k}"]`).value = EXAMPLE_FULL[i][k];
      item.querySelector('[data-star="5"]').dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    item.querySelector('[data-avg]').value = EXAMPLE[i].avg;
    item.querySelector('[data-count]').value = EXAMPLE[i].count;
    item.querySelector('[data-avg]').dispatchEvent(new Event('input', { bubbles: true }));
  });
  filling = false;
});
// The example is offered whenever every box in the currently shown mode is blank.
function syncExample() {
  const blank = items.every((item) =>
    [...item.querySelectorAll(`[data-panel="${item.dataset.mode}"] input`)].every((i) => i.value.trim() === '')
  );
  exampleButton.hidden = !blank;
}
document.addEventListener('input', syncExample);
syncExample();

// Two stacks of five stars between the items, filled from the bottom up by adjusted score.
const vstacks = [...document.querySelectorAll('[data-vstack]')];
vstacks.forEach((stack) => {
  for (let i = 0; i < 5; i++) {
    const star = document.createElement('span');
    star.className = 'vstar';
    star.innerHTML = starSvg('outline', false) + `<span class="vfill">${starSvg('solid', true)}</span>`;
    stack.append(star);
  }
});
const compare = document.getElementById('compare');
function paintStacks(rows) {
  compare.classList.toggle('empty', rows.some((r) => r === null));
  vstacks.forEach((stack, k) => {
    const lo = rows[k] ? rows[k].lo : 0;
    [...stack.children].forEach((star, i) => {
      star.querySelector('.vfill').style.setProperty('--p', `${Math.max(0, Math.min(1, lo - i)) * 100}%`);
    });
  });
  const ranks = [0, 1].map((k) => document.getElementById(`rank${k}`));
  ranks.forEach((r) => { r.textContent = ''; r.classList.remove('win'); });
  if (rows.some((r) => r === null)) return;
  const [a, b] = rows.map((r) => r.lo);
  const tie = Math.abs(a - b) < 0.005;
  ranks.forEach((r, k) => {
    const mine = rows[k].lo.toFixed(2);
    const win = rows[k].lo > rows[1 - k].lo;
    r.textContent = `${tie ? 'Tie' : win ? 'Winner' : 'Loser'} (${mine})`;
    r.classList.toggle('win', win && !tie);
  });
}

function paintBars(item) {
  const counts = [1, 2, 3, 4, 5].map((k) => {
    const text = item.querySelector(`[data-star="${k}"]`).value;
    const n = text.trim() === '' ? 0 : parseCount(text);
    return Number.isFinite(n) ? n : 0;
  });
  const max = Math.max(...counts, 1);
  counts.forEach((n, i) => {
    item.querySelector(`[data-bar="${i + 1}"]`).style.width = `${(n / max) * 100}%`;
  });
}

function update() {
  items.forEach(paintBars);
  const rows = items.map((item) => {
    const out = item.querySelector('[data-result]');
    const v = read(item);
    if (!v) {
      out.textContent = '';
      return null;
    }
    const row = v;
    const detail = item.dataset.mode === 'full'
      ? `<span class="sub">avg ${v.avg.toFixed(2)} from ${v.count.toLocaleString('en')} reviews</span>`
      : '';
    out.innerHTML = `<span>Adjusted <b>${row.lo.toFixed(2)}</b></span>${detail}`;
    return row;
  });

  paintStacks(rows);
  renderCharts(charts, rows[0], rows[1]);
  if (rows.some((r) => r === null)) {
    verdict.textContent = '';
    return;
  }
  const [a, b] = rows.map((r) => r.lo);
  if (Math.abs(a - b) < 0.005) verdict.textContent = 'Too close to call.';
  else verdict.textContent = `Item ${a > b ? 'A' : 'B'} ranks higher by ${Math.abs(a - b).toFixed(2)} stars.`;
}

document.addEventListener('input', update);
update();
