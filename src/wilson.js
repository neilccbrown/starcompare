const Z = 1.96;

// Wilson lower bound on a 1-5 star average, returned on the 1-5 scale.
export function adjustedScore(average, count, z = Z) {
  const p = (average - 1) / 4;
  const n = count;
  const z2 = z * z;
  const centre = p + z2 / (2 * n);
  const spread = z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n));
  const lb = (centre - spread) / (1 + z2 / n);
  return 1 + 4 * lb;
}
