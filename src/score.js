// Spread (standard deviation) of a single star rating, assumed when only the average is known.
export const ASSUMED_SD = 1.0;
// One-sided 95% confidence interval: in 95% of repeated samples, the lower bound is at or below the true rating.
const Z = 1.645;

// One-sided 95% critical value of Student's t (Cornish-Fisher expansion about the normal).
function tCritical(df) {
  return Z + (Z ** 3 + Z) / (4 * df) + (5 * Z ** 5 + 16 * Z ** 3 + 3 * Z) / (96 * df * df);
}

// Ratings run from 1 to 5 stars, so the interval never leaves that range.
const bounds = (centre, half) => ({ lo: Math.max(1, centre - half), hi: Math.min(5, centre + half) });

// Only the average and review count are known, so assume a typical spread of individual ratings.
export function boundsFromAverage(avg, count) {
  const half = (tCritical(Math.max(1, count - 1)) * ASSUMED_SD) / Math.sqrt(count);
  return { avg, count, ...bounds(avg, half) };
}

// Star frequencies (index 0 = 1 star). Bayesian method from Evan Miller's "Ranking Items With
// Star Ratings": a uniform Dirichlet prior (one pseudo-vote per star) gives the posterior mean and
// variance of the item's average rating in closed form. Returns null if there are no reviews.
export function boundsFromCounts(counts) {
  const n = counts.reduce((a, c) => a + c, 0);
  if (n < 1) return null;
  const k = counts.length;
  const total = n + k;
  let m1 = 0, m2 = 0;
  counts.forEach((c, i) => {
    const w = (c + 1) / total;
    m1 += (i + 1) * w;
    m2 += (i + 1) ** 2 * w;
  });
  const half = Z * Math.sqrt((m2 - m1 * m1) / (total + 1));
  const avg = counts.reduce((a, c, i) => a + c * (i + 1), 0) / n;
  return { avg, count: n, ...bounds(m1, half) };
}
