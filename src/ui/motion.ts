/**
 * Motion. The resting CSS is always the end state; motion only runs on a state change, and
 * never under `prefers-reduced-motion: reduce` (everything jumps to its end). Only transform and opacity move (plus
 * the numeral's `--wt-fill` and the expiry rule's scaleX). Exits are at most half the entry.
 *
 *   DURATION / EASE      the design's timings, in one place
 *   useReducedMotion     the gate, as a hook (follows the OS setting live)
 *   transition()         a View Transition when the browser has one, a FLIP fallback when it does not, an instant
 *                        update under reduced motion
 *   trigger()            replays a CSS ceremony on an element: print (the title wipe), fill (the numeral rises),
 *                        burn (an expiry rule burns down to the time left)
 */
import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

/** Milliseconds. */
export const DURATION = {
  /** the title's print wipe, steps(7) */
  print: 420,
  /** the hero card drops into the band (`d-drop`, inOut) */
  cardToBand: 500,
  /** the band folds into the strip (`a-fold`) */
  fold: 360,
  /** a lower third rises above the strip (`a-rise`) */
  rise: 340,
  /** the room's card slides in (`wt-sheet-in`) */
  sheet: 300,
  /** a popover sets down (`wt-pop`) */
  popover: 250,
  /** a slip lands (`d-slip`, the catch-up slip) */
  slip: 400,
  /** a wax seal must be held this long */
  hold: 600,
  /** an expiry rule burns from full to the time left (`a-burn`) */
  burn: 1600,
  /** a numeral's ink rises (`wt-fill`) */
  fill: 1200,
} as const;

/** The design's three curves. */
export const EASE = {
  /** easeOutCubic: fold, rise, slip, dock, the remote hand-over */
  out: 'cubic-bezier(0.215, 0.61, 0.355, 1)',
  /** easeInOutCubic: the card travelling into the band */
  inOut: 'cubic-bezier(0.645, 0.045, 0.355, 1)',
  /** a quick set-down: popover, sheet, burn, fill */
  snap: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
} as const;

const QUERY = '(prefers-reduced-motion: reduce)';

/** True when the person asked for less motion (false where there is no window, e.g. tests and SSR). */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(QUERY).matches;
}

function subscribeReduced(onChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => undefined;
  const query = window.matchMedia(QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** The reduced-motion gate as a hook; re-renders when the OS setting changes. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReduced, prefersReducedMotion, () => false);
}

// ---- transitions: View Transitions, FLIP fallback, instant ---------------------------------------------------

export type MotionMode = 'instant' | 'view-transition' | 'flip';

/** Which way a layout change is animated. Reduced motion always wins. */
export function motionMode({ reduced, viewTransitions, flip }: { reduced: boolean; viewTransitions: boolean; flip: boolean }): MotionMode {
  if (reduced) return 'instant';
  if (viewTransitions) return 'view-transition';
  return flip ? 'flip' : 'instant';
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface FlipInvert {
  x: number;
  y: number;
  sx: number;
  sy: number;
}

/** FLIP's "invert": the transform (origin 0 0) that puts the element's LAST box back on its FIRST box. */
export function flipInvert(first: Box, last: Box): FlipInvert {
  const ratio = (a: number, b: number) => (b > 0 && Number.isFinite(a / b) ? a / b : 1);
  return { x: first.left - last.left, y: first.top - last.top, sx: ratio(first.width, last.width), sy: ratio(first.height, last.height) };
}

export function isIdentity({ x, y, sx, sy }: FlipInvert): boolean {
  return Math.abs(x) < 0.5 && Math.abs(y) < 0.5 && Math.abs(sx - 1) < 0.005 && Math.abs(sy - 1) < 0.005;
}

export function flipTransform({ x, y, sx, sy }: FlipInvert): string {
  return `translate(${x}px, ${y}px) scale(${sx}, ${sy})`;
}

export interface TransitionOptions {
  /** The elements to FLIP when View Transitions are missing. Read before AND after the update; an element is
   * matched by its `data-flip` key, else by identity (so React may replace the node). */
  flip?: () => Iterable<HTMLElement>;
  duration?: number;
  easing?: string;
  /** false: skip View Transitions even where the browser has them (FLIP or instant only). */
  viewTransitions?: boolean;
}

type ViewTransitionDocument = Document & { startViewTransition?: (update: () => void) => { finished: Promise<void> } };

const boxOf = (el: HTMLElement): Box => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
};
const keyOf = (el: HTMLElement): string | HTMLElement => el.dataset.flip ?? el;

/**
 * Run a state update as one animated layout change. `update` is flushed synchronously (React's `flushSync`), so the
 * DOM is final when this measures it. Resolves when the motion is over (at once when instant).
 */
export function transition(update: () => void, options: TransitionOptions = {}): Promise<void> {
  const doc = typeof document === 'undefined' ? undefined : (document as ViewTransitionDocument);
  const hasVT = options.viewTransitions !== false && typeof doc?.startViewTransition === 'function';
  const mode = motionMode({ reduced: prefersReducedMotion(), viewTransitions: hasVT, flip: options.flip !== undefined });
  if (mode === 'instant' || !doc) {
    flushSync(update);
    return Promise.resolve();
  }
  if (mode === 'view-transition') {
    return doc.startViewTransition!(() => flushSync(update)).finished.then(
      () => undefined,
      () => undefined,
    );
  }
  const first = new Map<string | HTMLElement, Box>();
  for (const el of options.flip!()) first.set(keyOf(el), boxOf(el));
  flushSync(update);
  const runs: Array<Promise<unknown>> = [];
  for (const el of options.flip!()) {
    const from = first.get(keyOf(el));
    if (!from || typeof el.animate !== 'function') continue;
    const invert = flipInvert(from, boxOf(el));
    if (isIdentity(invert)) continue;
    const anim = el.animate([{ transformOrigin: '0 0', transform: flipTransform(invert) }, { transformOrigin: '0 0', transform: 'none' }], {
      duration: options.duration ?? DURATION.cardToBand,
      easing: options.easing ?? EASE.inOut,
    });
    runs.push(anim.finished.catch(() => undefined));
  }
  return Promise.all(runs).then(() => undefined);
}

// ---- ceremonies: print / fill / burn ------------------------------------------------------------------------------

export type Ceremony = 'print' | 'fill' | 'burn';

/** The class each ceremony's CSS hangs on (`ui.css`; all inside `prefers-reduced-motion: no-preference`). */
export const CEREMONY_CLASS: Record<Ceremony, string> = {
  print: 'wt-print', // on a Title
  fill: 'wt-num--rise', // on a Numeral
  burn: 'wt-exp--burn', // on an ExpiryRule
};

/**
 * Replay a ceremony on an element (restarts its CSS animation). Returns false, and does nothing, under reduced
 * motion: the resting CSS already is the end state.
 */
export function trigger(el: Element | null | undefined, ceremony: Ceremony): boolean {
  if (!el || prefersReducedMotion()) return false;
  const cls = CEREMONY_CLASS[ceremony];
  el.classList.remove(cls);
  void (el as HTMLElement).offsetWidth; // a style flush, so removing and adding the class restarts the animation
  el.classList.add(cls);
  return true;
}
