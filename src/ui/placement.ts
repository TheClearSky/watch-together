/**
 * Where a popover sits (pure). It rises `gap` px off an EDGE (the band or the strip, or the anchor itself) on the
 * preferred side, flips to the other side when it does not fit, is kept `margin` px inside the bounds, and its tip
 * points at the ANCHOR's centre (the tab that opened it), kept `tipInset` px from the popover's corners.
 *
 * The chat popover: 336 × 424, 16 px above the strip, 16 px from the right edge, tip on CHAT.
 */

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type Side = 'top' | 'bottom';
export type Align = 'start' | 'center' | 'end';

export interface PlaceInput {
  /** what the tip points at */
  anchor: Rect;
  /** what the popover stands off (default: the anchor) */
  edge?: Rect;
  size: { width: number; height: number };
  bounds: Rect;
  side?: Side;
  align?: Align;
  gap?: number;
  margin?: number;
  tipInset?: number;
}

export interface Placement {
  left: number;
  top: number;
  side: Side;
  /** the tip's centre, px from the popover's left edge */
  tipLeft: number;
}

const clamp = (n: number, lo: number, hi: number) => (hi < lo ? lo : Math.min(hi, Math.max(lo, n)));

export function placePopover({ anchor, edge = anchor, size, bounds, side = 'top', align = 'center', gap = 16, margin = 16, tipInset = 18 }: PlaceInput): Placement {
  const above = edge.top - gap - size.height;
  const below = edge.top + edge.height + gap;
  const fitsAbove = above >= bounds.top + margin;
  const fitsBelow = below + size.height <= bounds.top + bounds.height - margin;
  const chosen: Side = side === 'top' ? (fitsAbove || !fitsBelow ? 'top' : 'bottom') : fitsBelow || !fitsAbove ? 'bottom' : 'top';
  const top = chosen === 'top' ? above : below;

  const centre = anchor.left + anchor.width / 2;
  const wanted = align === 'start' ? anchor.left : align === 'end' ? anchor.left + anchor.width - size.width : centre - size.width / 2;
  const left = clamp(wanted, bounds.left + margin, bounds.left + bounds.width - margin - size.width);
  const tipLeft = clamp(centre - left, tipInset, size.width - tipInset);
  return { left: Math.round(left), top: Math.round(top), side: chosen, tipLeft: Math.round(tipLeft) };
}
