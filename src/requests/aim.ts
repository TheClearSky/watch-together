/**
 * Moving the mouse over the film brings the player's bar and the band back,
 * and the slip above the strip goes up with them. Somebody on their way to
 * press that slip must not have it taken away: while the mouse heads for it,
 * the film does not wake.
 */
type Point = { x: number; y: number };
type Box = { left: number; top: number; right: number; bottom: number };
type Aim = 'still' | 'towards' | 'elsewhere';

/** Less than this is a nudge, not a direction yet. */
const NUDGE_PX = 8;
/** Share of the way that must bring the mouse closer, when it would pass the slip by: within about 45 degrees. */
const TOWARDS = 0.7;

function distance({ x, y }: Point, box: Box): number {
  return Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom));
}

/** Would the mouse reach the slip if it went straight on? */
function meets(box: Box, from: Point, to: Point): boolean {
  let near = 0;
  let far = Infinity;
  for (const [at, step, low, high] of [
    [from.x, to.x - from.x, box.left, box.right],
    [from.y, to.y - from.y, box.top, box.bottom],
  ]) {
    if (step === 0) {
      if (at < low || at > high) return false;
      continue;
    }
    near = Math.max(near, Math.min((low - at) / step, (high - at) / step));
    far = Math.min(far, Math.max((low - at) / step, (high - at) / step));
  }
  return near <= far;
}

function aimAt(box: Box, from: Point, to: Point): Aim {
  const moved = Math.hypot(to.x - from.x, to.y - from.y);
  if (moved < NUDGE_PX) return 'still';
  return meets(box, from, to) || distance(from, box) - distance(to, box) >= moved * TOWARDS ? 'towards' : 'elsewhere';
}

export { aimAt };
export type { Aim, Box, Point };
