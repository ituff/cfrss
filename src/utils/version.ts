/**
 * Version helpers for the About panel.
 *
 * Release tags and package.json versions are compared numerically
 * ("1.2.3", "v2026.12.22", "1.2.3-rc1"). Anything that is not a dotted
 * number is treated as unknown rather than guessed — the UI shows
 * "unavailable" instead of claiming an update exists.
 */

/** Strip surrounding whitespace and an optional leading `v` / `V`. */
export function normalizeVersion(version: string): string {
  return version.trim().replace(/^v/i, '');
}

/**
 * Numeric parts of a dotted version, or null when the string is not numeric.
 * Pre-release / build metadata (`-rc1`, `+build`) is ignored for ordering.
 */
export function parseVersionParts(version: string): number[] | null {
  const core = normalizeVersion(version).split(/[-+]/)[0];
  if (!/^\d+(?:\.\d+)*$/.test(core)) return null;
  return core.split('.').map((part) => Number(part));
}

/**
 * Compare two versions: -1 when `a < b`, 0 when equal, 1 when `a > b`.
 * Missing trailing parts count as zero, so "1.2" equals "1.2.0".
 * Returns null when either side is not a numeric version.
 */
export function compareVersions(a: string, b: string): number | null {
  const partsA = parseVersionParts(a);
  const partsB = parseVersionParts(b);
  if (!partsA || !partsB) return null;

  const length = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < length; i++) {
    const left = partsA[i] ?? 0;
    const right = partsB[i] ?? 0;
    if (left !== right) return left > right ? 1 : -1;
  }
  return 0;
}

/** True when `latest` is a newer numeric version than `current`; null when unknown. */
export function isNewerVersion(latest: string, current: string): boolean | null {
  const result = compareVersions(latest, current);
  return result === null ? null : result > 0;
}
