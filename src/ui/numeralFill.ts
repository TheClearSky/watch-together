/**
 * The outlined numeral's fill: one Shippori numeral, outlined, with an ink fill rising from its foot. The fill
 * is a share of the numeral's box, 0 to 1, and always says something true:
 *   - the band's `3 HERE`: the film's progress (36.6 % at 0:41:12 of 1:52:30);
 *   - the knock clock `0:23`: the knock's age over the honest "up to about a minute" (23 / 60 = 38 %), full at 60 s;
 *   - `0 NOBODY YET`, a lower third's clock: empty; the explainer's step numbers: full.
 * Pure helpers; Numeral.tsx takes the 0..1 value.
 */

/** Clamp to 0..1; anything that is not a finite number is 0 (an unknown duration fills nothing). */
export function clampFill(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return value >= 1 ? 1 : value;
}

/** The film's progress: position / duration (an unknown or zero duration fills nothing). */
export function progressFill(position: number, duration: number): number {
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  return clampFill(position / duration);
}

/** The knock clock: seconds knocking over the window (60 s, "up to about a minute"); holds full after it. */
export function knockFill(elapsedSeconds: number, windowSeconds = 60): number {
  if (!Number.isFinite(windowSeconds) || windowSeconds <= 0) return 0;
  return clampFill(elapsedSeconds / windowSeconds);
}

/** The CSS value for `--wt-to`: a percentage rounded to 0.1 (`0.366` → `"36.6%"`). */
export function fillPercent(fill: number): string {
  const tenths = Math.round(clampFill(fill) * 1000) / 10;
  return `${tenths}%`;
}
