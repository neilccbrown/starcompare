import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boundsFromCounts, boundsFromAverage, tCritical } from '../src/score.js';

// Independent transcription of Evan Miller's "Ranking Items With Star Ratings" criterion:
//   S = sum_k s_k (n_k+1)/(N+K)
//       - z * sqrt( ( sum_k s_k^2 (n_k+1)/(N+K) - (sum_k s_k (n_k+1)/(N+K))^2 ) / (N+K+1) )
// with s_k = k. Written in a deliberately different style from score.js. Z matches score.js (1.645).
function millerScore(n, z = 1.645) {
  const K = n.length;
  const N = n.reduce((a, b) => a + b, 0);
  const p = n.map((c) => (c + 1) / (N + K));
  const mean = p.reduce((a, pk, i) => a + (i + 1) * pk, 0);
  const second = p.reduce((a, pk, i) => a + (i + 1) ** 2 * pk, 0);
  return mean - z * Math.sqrt((second - mean ** 2) / (N + K + 1));
}

const CASES = [
  [0, 0, 0, 0, 1],
  [0, 0, 0, 1, 7],
  [30, 30, 90, 350, 700],
  [100, 0, 0, 0, 0],
  [5, 5, 5, 5, 5],
  [1, 0, 0, 0, 0],
  [12345, 678, 9, 1011, 121314],
];

for (const counts of CASES) {
  test(`full-breakdown score matches Miller's formula for [${counts}]`, () => {
    const r = boundsFromCounts(counts);
    assert.ok(Math.abs(r.lo - millerScore(counts)) < 1e-9, `${r.lo} vs ${millerScore(counts)}`);
  });
}

test('pinned values (hand-checked against the formula)', () => {
  const lo = (c) => boundsFromCounts(c).lo.toFixed(4);
  assert.equal(lo([0, 0, 0, 0, 1]), '2.4065');
  assert.equal(lo([30, 30, 90, 350, 700]), '4.3339');
  assert.equal(lo([0, 0, 0, 1, 7]), '3.5859');
});

test('reports the raw average and review count, and null for no reviews', () => {
  const r = boundsFromCounts([30, 30, 90, 350, 700]);
  assert.equal(r.count, 1200);
  assert.ok(Math.abs(r.avg - (30 + 60 + 270 + 1400 + 3500) / 1200) < 1e-12);
  assert.equal(boundsFromCounts([0, 0, 0, 0, 0]), null);
});

test('more evidence at the same proportions raises the score', () => {
  const small = boundsFromCounts([1, 1, 2, 4, 8]).lo;
  const large = boundsFromCounts([100, 100, 200, 400, 800]).lo;
  assert.ok(large > small);
});

// Reference one-sided 95% t quantiles (computed by numerically inverting the t distribution).
const T_REF = { 1: 6.314, 2: 2.920, 3: 2.353, 4: 2.132, 5: 2.015, 10: 1.812, 20: 1.725, 30: 1.697, 31: 1.696, 40: 1.684, 60: 1.671, 120: 1.658 };
test('t critical values match the reference at small and large df', () => {
  for (const [df, t] of Object.entries(T_REF)) {
    assert.ok(Math.abs(tCritical(Number(df)) - t) < 0.001, `df ${df}: ${tCritical(Number(df))} vs ${t}`);
  }
});

test('t critical values fall smoothly as df grows, across the table/series join', () => {
  for (let df = 1; df < 200; df++) assert.ok(tCritical(df + 1) < tCritical(df), `df ${df}`);
});

test('average mode: tiny samples are no longer treated as more certain than they are', () => {
  // 3 reviews = 2 degrees of freedom: half-width = 2.920 * 1 / sqrt(3)
  assert.ok(Math.abs(boundsFromAverage(5, 3).lo - (5 - 2.920 / Math.sqrt(3))) < 1e-9);
  // 2 reviews = 1 degree of freedom: half-width 6.314 / sqrt(2) = 4.46, so even 5.0 floors at 1
  assert.equal(boundsFromAverage(5, 2).lo, 1);
  assert.equal(boundsFromAverage(5, 1).lo, 1);
});
