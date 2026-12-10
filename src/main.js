import { adjustedScore } from './wilson.js';

const items = [...document.querySelectorAll('[data-item]')];
const verdict = document.getElementById('verdict');

function read(item) {
  const avg = parseFloat(item.querySelector('[data-avg]').value);
  const count = Number(item.querySelector('[data-count]').value.replace(/,/g, ''));
  if (!(avg >= 1 && avg <= 5) || !Number.isInteger(count) || count < 1) return null;
  return { avg, count };
}

function update() {
  const scores = items.map((item) => {
    const out = item.querySelector('[data-result]');
    const v = read(item);
    if (!v) {
      out.textContent = '';
      return null;
    }
    const adj = adjustedScore(v.avg, v.count);
    out.innerHTML = `<span>Raw <b>${v.avg.toFixed(2)}</b></span><span>Adjusted <b>${adj.toFixed(2)}</b></span>`;
    return adj;
  });

  if (scores.some((s) => s === null)) {
    verdict.textContent = '';
    return;
  }
  const [a, b] = scores;
  if (Math.abs(a - b) < 0.005) verdict.textContent = 'Too close to call.';
  else verdict.textContent = `Item ${a > b ? 'A' : 'B'} ranks higher by ${Math.abs(a - b).toFixed(2)} stars.`;
}

document.addEventListener('input', update);
update();
