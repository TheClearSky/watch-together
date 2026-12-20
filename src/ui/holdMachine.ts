/**
 * The wax seal's hold-to-confirm as a pure state machine, plus a small driver that owns its timers.
 *
 *   hold      press (pointer, or Enter / Space held down) and keep holding `holdMs` (0.6 s): confirmed the moment
 *             the ring closes. Let go early: nothing happens (cancelled), unless it was a TAP (shorter than `tapMs`)
 *   tap       a tap, a quick Enter / Space, or a click with no press seen (a screen reader's activation) takes the
 *             PLAIN path: the app's confirm dialog when it gives one (`fallback`), else a two-step confirm
 *   two-step  under reduced motion there is no hold at all: the first activation ARMS the seal ("Press again to
 *             confirm"), the second confirms. The arm lapses after `armMs` or when focus leaves.
 *
 * Effects tell the component what just happened: `confirm` (do it), `fallback` (open the dialog), `arm`, `disarm`,
 * `cancel` (an early release or the pointer left). Pure: every event carries its own time.
 */

export type HoldVia = 'pointer' | 'key';

export type HoldState =
  | { kind: 'idle' }
  /** a press is down; `armedSince` when it is the second step of a two-step */
  | { kind: 'holding'; via: HoldVia; since: number; armedSince?: number }
  | { kind: 'armed'; since: number }
  | { kind: 'done' };

export type HoldEvent =
  | { type: 'press'; via: HoldVia; at: number }
  | { type: 'release'; at: number }
  /** the hold was interrupted: the pointer left the seal, or the browser cancelled it */
  | { type: 'cancel' }
  /** focus left the seal */
  | { type: 'blur' }
  /** an activation with no press seen (screen readers, programmatic clicks) */
  | { type: 'click'; at: number }
  /** a timer fired: the hold may be complete, the arm may have lapsed */
  | { type: 'tick'; at: number }
  | { type: 'reset' };

export type HoldEffect = 'confirm' | 'fallback' | 'arm' | 'disarm' | 'cancel' | null;

export interface HoldConfig {
  /** how long to hold (0.6 s) */
  holdMs: number;
  /** a release sooner than this is a tap, not a failed hold */
  tapMs: number;
  /** how long an armed seal waits for its second press */
  armMs: number;
  /** reduced motion: a two-step confirm instead of a hold */
  twoStep: boolean;
  /** the app offers a plain confirm dialog for taps / keyboards / screen readers */
  fallback: boolean;
}

export const HOLD_DEFAULTS: HoldConfig = { holdMs: 600, tapMs: 250, armMs: 5000, twoStep: false, fallback: false };

export const IDLE: HoldState = { kind: 'idle' };

const result = (state: HoldState, effect: HoldEffect = null) => ({ state, effect });

/** The plain path for a tap or a click: the dialog if there is one (and we are not in two-step), else arm. */
function plain(at: number, config: HoldConfig) {
  return config.fallback && !config.twoStep ? result(IDLE, 'fallback') : result({ kind: 'armed', since: at }, 'arm');
}

export function holdStep(state: HoldState, event: HoldEvent, config: HoldConfig): { state: HoldState; effect: HoldEffect } {
  if (event.type === 'reset') return result(IDLE);
  switch (state.kind) {
    case 'idle':
      if (event.type === 'press') return result({ kind: 'holding', via: event.via, since: event.at });
      if (event.type === 'click') return plain(event.at, config);
      return result(state);

    case 'holding': {
      if (event.type === 'tick') {
        if (!config.twoStep && event.at - state.since >= config.holdMs) return result({ kind: 'done' }, 'confirm');
        return result(state);
      }
      if (event.type === 'release') {
        const held = event.at - state.since;
        if (!config.twoStep && held >= config.holdMs) return result({ kind: 'done' }, 'confirm');
        if (state.armedSince !== undefined) return result({ kind: 'done' }, 'confirm'); // the second step
        if (config.twoStep || held < config.tapMs) return plain(event.at, config);
        return result(IDLE, 'cancel'); // let go before the ring closed
      }
      if (event.type === 'cancel') {
        return state.armedSince !== undefined ? result({ kind: 'armed', since: state.armedSince }) : result(IDLE, 'cancel');
      }
      if (event.type === 'blur') return result(IDLE, state.armedSince !== undefined ? 'disarm' : 'cancel');
      return result(state); // a second press or a click while held changes nothing
    }

    case 'armed':
      if (event.type === 'press') return result({ kind: 'holding', via: event.via, since: event.at, armedSince: state.since });
      if (event.type === 'click') return result({ kind: 'done' }, 'confirm');
      if (event.type === 'tick' && event.at - state.since >= config.armMs) return result(IDLE, 'disarm');
      if (event.type === 'blur') return result(IDLE, 'disarm');
      return result(state);

    case 'done':
      return result(state);
  }
}

/** The ring, 0..1: grows while held (never under two-step), full once armed or done. */
export function holdProgress(state: HoldState, at: number, config: HoldConfig): number {
  if (state.kind === 'done' || state.kind === 'armed') return 1;
  if (state.kind === 'holding') {
    if (state.armedSince !== undefined) return 1;
    if (config.twoStep) return 0;
    return Math.min(1, Math.max(0, (at - state.since) / config.holdMs));
  }
  return 0;
}

// ---- the driver: state + timers --------------------------------------------------------------------------------

export interface HoldHandlers {
  onChange?: (state: HoldState) => void;
  onConfirm?: () => void;
  onFallback?: () => void;
  onEffect?: (effect: Exclude<HoldEffect, null>) => void;
}

export interface HoldMachine {
  send: (event: HoldEvent) => HoldEffect;
  state: () => HoldState;
  configure: (config: Partial<HoldConfig>) => void;
  dispose: () => void;
}

/** After a confirm the seal shows its closed ring this long, then rests again. */
export const DONE_REST_MS = 1500;

export function createHoldMachine(
  initial: Partial<HoldConfig>,
  handlers: HoldHandlers = {},
  clock: { now?: () => number; setTimer?: (fn: () => void, ms: number) => unknown; clearTimer?: (id: unknown) => void } = {},
): HoldMachine {
  let config: HoldConfig = { ...HOLD_DEFAULTS, ...initial };
  let state: HoldState = IDLE;
  let timer: unknown = null;
  const now = clock.now ?? (() => Date.now());
  const setTimer = clock.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer = clock.clearTimer ?? ((id: unknown) => clearTimeout(id as ReturnType<typeof setTimeout>));

  const stop = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
  };
  const schedule = () => {
    stop();
    if (state.kind === 'holding' && !config.twoStep && state.armedSince === undefined) {
      timer = setTimer(() => send({ type: 'tick', at: now() }), Math.max(0, config.holdMs - (now() - state.since)));
    } else if (state.kind === 'armed') {
      timer = setTimer(() => send({ type: 'tick', at: now() }), Math.max(0, config.armMs - (now() - state.since)));
    } else if (state.kind === 'done') {
      timer = setTimer(() => send({ type: 'reset' }), DONE_REST_MS);
    }
  };
  function send(event: HoldEvent): HoldEffect {
    const next = holdStep(state, event, config);
    const changed = next.state !== state;
    state = next.state;
    if (changed) {
      schedule();
      handlers.onChange?.(state);
    }
    if (next.effect) {
      handlers.onEffect?.(next.effect);
      if (next.effect === 'confirm') handlers.onConfirm?.();
      if (next.effect === 'fallback') handlers.onFallback?.();
    }
    return next.effect;
  }
  return {
    send,
    state: () => state,
    configure(partial) {
      const before = config;
      config = { ...config, ...partial };
      // switching to two-step mid-hold (the OS setting changed): drop the hold
      if (!before.twoStep && config.twoStep && state.kind === 'holding') send({ type: 'blur' });
    },
    dispose: stop,
  };
}
