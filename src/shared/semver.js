const parseParts = version =>
  String(version || "0.0.0")
    .trim()
    .replace(/^v/i, "")
    .split("-")[0]
    .split(".")
    .map(n => {
      const parsed = Number.parseInt(n, 10);
      return Number.isFinite(parsed) ? parsed : 0;
    });

/**
 * Compares two semver strings (with or without leading "v").
 * Returns 1 if a > b, -1 if a < b, 0 if equal.
 */
export const compareSemver = (a, b) => {
  const pa = parseParts(a);
  const pb = parseParts(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i += 1) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
};
