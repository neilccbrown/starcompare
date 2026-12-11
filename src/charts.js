const COL = { A: '#ffd23f', B: '#7fd1ff' };
const W = 600, H = 190, L = 16, R = 16, B = 28;

// a and b are { avg, lo, hi } (lo is the one-sided 95% lower bound of the true rating), or null if not yet valid.
export function renderCharts(el, a, b) {
  if (!a || !b) { el.innerHTML = ''; return; }
  const rows = [{ k: 'A', ...a }, { k: 'B', ...b }];
  const pad = 0.1;
  const lo = Math.max(0, Math.min(...rows.map((r) => r.lo)) - pad);
  const hi = Math.min(5, Math.max(...rows.map((r) => r.hi)) + pad);
  const sx = (x) => L + ((x - lo) / (hi - lo)) * (W - L - R);
  const step = hi - lo > 2 ? 0.5 : hi - lo > 0.8 ? 0.2 : hi - lo > 0.3 ? 0.1 : 0.05;
  let ticks = '';
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) {
    ticks += `<line x1="${sx(v)}" x2="${sx(v)}" y1="${H - B}" y2="${H - B + 4}" stroke="#fff6"/><text x="${sx(v)}" y="${H - 8}" text-anchor="middle" fill="#fffa" font-size="11">${+v.toFixed(2)}</text>`;
  }
  const body = rows.map((r, i) => {
    const y = 58 + i * 60;
    return `<text x="${L}" y="${y - 32}" fill="#fff" font-size="12">Item ${r.k}</text>
      <line x1="${sx(r.lo)}" x2="${sx(r.hi)}" y1="${y}" y2="${y}" stroke="${COL[r.k]}" stroke-width="4" stroke-linecap="round" stroke-opacity=".6"/>
      <line x1="${sx(r.avg)}" x2="${sx(r.avg)}" y1="${y - 9}" y2="${y + 9}" stroke="#fff" stroke-width="2.5"/>
      <text x="${sx(r.avg)}" y="${y - 14}" text-anchor="middle" fill="#fffd" font-size="11">avg ${r.avg.toFixed(2)}</text>
      <circle cx="${sx(r.lo)}" cy="${y}" r="7" fill="${COL[r.k]}" stroke="#0b1a36" stroke-width="2"/>
      <text x="${sx(r.lo)}" y="${y + 24}" text-anchor="middle" fill="#fff" font-size="12" font-weight="600">${r.lo.toFixed(2)}</text>
      <text x="${sx(r.hi)}" y="${y + 24}" text-anchor="middle" fill="#fffa" font-size="11">${r.hi.toFixed(2)}</text>`;
  }).join('');
  el.innerHTML = `
    <h2>Range for each item's true rating</h2>
    <figure>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Range of true rating for each item">
        <line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="#fff6"/>${ticks}${body}
      </svg>
      <p class="note">The big dot is the adjusted score: we are 95% sure the true rating is at least this. The white notch is the average star rating. A long bar to the right of the dot means few reviews and more uncertainty.</p>
    </figure>`;
}
