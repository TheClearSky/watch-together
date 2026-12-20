/**
 * Where Pop (the character + its bubble, one box) stands: beside the thing it
 * points at, inside the viewport. Pure, so it is table-tested.
 *
 *   corner      top       corner
 *        ┌────────────┐
 *   left │   target   │ right      on every side it may also slide along the
 *        └────────────┘            target, or stand just past a button there
 *   corner    bottom      corner
 *
 * All those places are compared: what each would hide counts most (the target
 * first, then what the visitor has to press, then any other button), then how
 * far it is from the target. So it hides something only where the screen has
 * no free place at all.
 */

type Box = { readonly width: number; readonly height: number };
type Rect = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
type Side = 'top' | 'bottom' | 'left' | 'right';
type Placed = { readonly x: number; readonly y: number; readonly side: Side | 'corner' };
type PlacementPreference = 'auto' | 'top' | 'bottom' | 'left' | 'right' | 'center';

type PlaceOptions = {
  /** Space kept from the viewport edges. */
  margin?: number;
  /** Space between the target and the box. */
  gap?: number;
  /** How much the target is grown first (the spotlight's padding + ring). */
  avoid?: number;
  /** What the visitor has to press or read next to the target: kept clear before anything else but the target. */
  needed?: readonly Rect[];
  /** Everything else that can be pressed: kept clear as far as there is room. */
  controls?: readonly Rect[];
  /** What is printed on the page: kept in sight where that costs nothing else. */
  words?: readonly Rect[];
};

function overlapArea(a: Rect, b: Rect): number {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return width > 0 && height > 0 ? width * height : 0;
}

function clamp(value: number, min: number, max: number): number {
  return max < min ? min : Math.min(Math.max(value, min), max);
}

/** What hiding these costs: a whole one costs `weight`, and touching one costs half of it already. */
function hiding(rect: Rect, others: readonly Rect[], weight: number): number {
  let cost = 0;
  for (const other of others) {
    const hidden = overlapArea(rect, other);
    if (hidden > 0) cost += weight * (0.5 + (0.5 * hidden) / (other.width * other.height));
  }
  return cost;
}

const grown = (rect: Rect, by: number): Rect => ({ x: rect.x - by, y: rect.y - by, width: rect.width + 2 * by, height: rect.height + 2 * by });

/** The empty space between two boxes, along the longer way. */
function distance(a: Rect, b: Rect): number {
  const x = Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width), 0);
  const y = Math.max(b.y - (a.y + a.height), a.y - (b.y + b.height), 0);
  return Math.hypot(x, y);
}

/** Which side of the target a box is on (`corner`: it touches it). */
function sideOf(box: Rect, target: Rect): Side | 'corner' {
  const sides: [Side, number][] = [
    ['bottom', box.y - (target.y + target.height)],
    ['top', target.y - (box.y + box.height)],
    ['right', box.x - (target.x + target.width)],
    ['left', target.x - (box.x + box.width)],
  ];
  const [side, space] = sides.reduce((best, next) => (next[1] > best[1] ? next : best));
  return space >= 0 ? side : 'corner';
}

/** How much of the screen lies on that side of the target. */
function beyond(viewport: Box, target: Rect, side: Side): number {
  const { x, y, width, height } = target;
  return { top: y, bottom: viewport.height - y - height, left: x, right: viewport.width - x - width }[side];
}

function placeGuide(
  viewport: Box,
  box: Box,
  target: Rect | null,
  preference: PlacementPreference = 'auto',
  options: PlaceOptions = {},
): Placed {
  const margin = options.margin ?? 12;
  const gap = options.gap ?? 14;
  const avoid = options.avoid ?? 10;
  const needed = (options.needed ?? []).map((rect) => grown(rect, avoid));
  const controls = options.controls ?? [];
  const maxX = Math.max(margin, viewport.width - box.width - margin);
  const maxY = Math.max(margin, viewport.height - box.height - margin);

  const t = target === null || preference === 'center' ? null : grown(target, avoid);
  // Talking, not pointing: bottom-right on a computer, bottom-centre on a phone.
  const home = { x: viewport.width < 640 ? clamp((viewport.width - box.width) / 2, margin, maxX) : maxX, y: maxY };

  const xs = new Set([margin, maxX, home.x]);
  const ys = new Set([margin, maxY]);
  const beside = (rect: Rect, space: number) => {
    xs.add(rect.x - space - box.width).add(rect.x + rect.width + space);
    ys.add(rect.y - space - box.height).add(rect.y + rect.height + space);
  };
  if (t) {
    beside(t, gap);
    xs.add(t.x).add(t.x + t.width - box.width).add(t.x + t.width / 2 - box.width / 2);
    ys.add(t.y).add(t.y + t.height - box.height).add(t.y + t.height / 2 - box.height / 2);
  }
  for (const rect of [...needed, ...controls]) beside(rect, gap / 2);

  let best: Placed = { ...home, side: 'corner' };
  let least = Infinity;
  for (const wantedX of xs)
    for (const wantedY of ys) {
      const x = clamp(wantedX, margin, maxX);
      const y = clamp(wantedY, margin, maxY);
      const rect = { x, y, width: box.width, height: box.height };
      const side = t ? sideOf(rect, t) : 'corner';
      let cost = hiding(rect, needed, 20_000) + hiding(rect, controls, 400) + hiding(rect, options.words ?? [], 60);
      if (t) {
        const hidden = overlapArea(rect, t);
        if (hidden > 0) cost += 1_000_000 + hidden;
        cost += distance(rect, t) + 0.1 * Math.hypot(x + box.width / 2 - (t.x + t.width / 2), y + box.height / 2 - (t.y + t.height / 2));
        // All the same otherwise: where the page has more room.
        if (side !== 'corner') cost -= 0.02 * beyond(viewport, t, side);
        if (preference !== 'auto' && preference !== 'center' && side !== preference) cost += 300;
      } else cost += 0.2 * Math.hypot(x - home.x, y - home.y);
      if (cost < least) {
        least = cost;
        best = { x, y, side };
      }
    }
  return best;
}

export { overlapArea, placeGuide };
export type { Box, Placed, PlacementPreference, Rect, Side };
