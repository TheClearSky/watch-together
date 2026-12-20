/** Touch on the film: one tap or two, and where. */

const DOUBLE_TAP_MS = 280;
/** Browsers follow a tap with synthetic mouse events for about this long. */
const TOUCH_ECHO_MS = 800;

/** `x` is across the film, 0 to 1. */
type Tap = { at: number; x: number };

function isDoubleTap(previous: Tap | null, next: Tap): boolean {
  return previous !== null && next.at - previous.at < DOUBLE_TAP_MS && Math.abs(previous.x - next.x) < 0.2;
}

/** Outer thirds seek, the middle plays and pauses. */
function tapSide(x: number): 'left' | 'center' | 'right' {
  return x < 1 / 3 ? 'left' : x > 2 / 3 ? 'right' : 'center';
}

/** Is this `click` / `dblclick` only the echo of a touch? */
function isTouchEcho(now: number, lastTouchAt: number): boolean {
  return now - lastTouchAt < TOUCH_ECHO_MS;
}

export { DOUBLE_TAP_MS, isDoubleTap, isTouchEcho, tapSide };
export type { Tap };
