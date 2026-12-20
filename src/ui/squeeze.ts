/**
 * The title squeeze (by size): Shippori titles are set
 * `scaleX(.76)` at 40 px and above, `.86` from 22 to 39 px, and never squeezed below 22 px. A transform does not
 * change the layout box, so the box is collapsed by a negative right margin measured after the fonts load.
 * Pure: no DOM here (Title.tsx measures).
 */

/** The horizontal squeeze for a title set at `px` (its computed font size). 1 = not squeezed. */
export function squeezeFor(px: number): number {
  if (!Number.isFinite(px) || px < 22) return 1;
  return px >= 40 ? 0.76 : 0.86;
}

/**
 * The negative right margin (px) that collapses a squeezed title's layout box to what is drawn: the design's
 * `marginRight = -offsetWidth * (1 - k)`, rounded to 0.1 px. `width` is the UNtransformed box width.
 */
export function squeezeMargin(width: number, factor: number): number {
  if (!Number.isFinite(width) || width <= 0 || factor >= 1) return 0;
  return Math.round(-width * (1 - factor) * 10) / 10;
}
