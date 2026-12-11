// Spread (standard deviation) of a single star rating, assumed when only the average is known.
export const ASSUMED_SD = 1.0;
// One-sided 95% confidence interval: in 95% of repeated samples, the lower bound is at or below the true rating.
const Z = 1.645;

// One-sided 95% critical values of Student's t for 1..30 degrees of freedom (standard table).
// The series below is inaccurate for very small df (it gives 4.59 for df 1, true value 6.31).
const T95 = [
  6.314, 2.920, 2.353, 2.132, 2.015, 1.943, 1.895, 1.860, 1.833, 1.812,
  1.796, 1.782, 1.771, 1.761, 1.753, 1.746, 1.740, 1.734, 1.729, 1.725,
  1.721, 1.717, 1.714, 1.711, 1.708, 1.706, 1.703, 1.701, 1.699, 1.697,
];

// One-sided 95% critical value of Student's t: exact table for small df, then a Cornish-Fisher
// expansion about the normal, which is accurate to well under 0.001 beyond 30 degrees of freedom.
export function tCritical(df) {
  if (df <= T95.length) return T95[df - 1];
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
