/**
 * The primitives: the pure rules behind them (the repo's vitest runs in node, with no DOM library, so
 * every behaviour lives in a pure function the components call): the hold machine and its driver (fake timers),
 * the expiry maths, the one-popover-at-a-time store, the popover placement, the Menu keyboard map, the Sheet focus
 * trap, the motion gate and FLIP maths, and the static markup that carries meaning.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HANDSHAKE_TIMEOUT_MS } from '@theclearsky/easy-peer-room';
import { createHoldMachine, holdProgress, holdStep, HOLD_DEFAULTS, IDLE, type HoldConfig, type HoldEvent, type HoldState } from '../holdMachine';
import { expiryFraction, expiryLeftMs, formatLeft, isExpired, KNOCK_WINDOW_MS, msToNextChange } from '../expiry';
import { createPopoverStore } from '../popoverStore';
import { placePopover } from '../placement';
import { menuButtonKey, menuKey, type MenuItemInfo } from '../menuKeys';
import { trapStep } from '../focusTrap';
import { CEREMONY_CLASS, DURATION, flipInvert, flipTransform, isIdentity, motionMode, prefersReducedMotion, trigger } from '../motion';
import { ExpiryRule } from '../ExpiryRule';
import { LowerThird } from '../LowerThird';
import { HoldSeal, WAX_PATH } from '../HoldSeal';
import { Button } from '../Button';

// ---------------------------------------------------------------------------------------------------------------
// the hold machine

const HOLD: HoldConfig = { ...HOLD_DEFAULTS, holdMs: 600, tapMs: 250, armMs: 5000 };
const run = (events: HoldEvent[], config: HoldConfig = HOLD, from: HoldState = IDLE) => {
  let state = from;
  const effects: string[] = [];
  for (const event of events) {
    const next = holdStep(state, event, config);
    state = next.state;
    if (next.effect) effects.push(next.effect);
  }
  return { state, effects };
};

describe('holdMachine: press and hold', () => {
  it('a press starts a hold; the ring grows with the time held', () => {
    const { state } = run([{ type: 'press', via: 'pointer', at: 1000 }]);
    expect(state).toEqual({ kind: 'holding', via: 'pointer', since: 1000 });
    expect(holdProgress(state, 1000, HOLD)).toBe(0);
    expect(holdProgress(state, 1300, HOLD)).toBe(0.5);
    expect(holdProgress(state, 1900, HOLD)).toBe(1);
  });
  it('completes when the ring closes, while still held (the tick at 600 ms)', () => {
    const { state, effects } = run([
      { type: 'press', via: 'pointer', at: 0 },
      { type: 'tick', at: 599 },
      { type: 'tick', at: 600 },
    ]);
    expect(state.kind).toBe('done');
    expect(effects).toEqual(['confirm']);
  });
  it('a release after the full hold also confirms (a late timer), and a later release changes nothing', () => {
    expect(run([{ type: 'press', via: 'pointer', at: 0 }, { type: 'release', at: 650 }]).effects).toEqual(['confirm']);
    expect(run([{ type: 'press', via: 'pointer', at: 0 }, { type: 'tick', at: 600 }, { type: 'release', at: 700 }]).effects).toEqual(['confirm']);
  });
  it('releasing early cancels: nothing happens', () => {
    const { state, effects } = run([{ type: 'press', via: 'pointer', at: 0 }, { type: 'release', at: 400 }]);
    expect(state).toEqual(IDLE);
    expect(effects).toEqual(['cancel']);
  });
  it('the pointer leaving the seal, or focus leaving it, cancels the hold', () => {
    expect(run([{ type: 'press', via: 'pointer', at: 0 }, { type: 'cancel' }]).effects).toEqual(['cancel']);
    expect(run([{ type: 'press', via: 'key', at: 0 }, { type: 'blur' }]).effects).toEqual(['cancel']);
  });
  it('a hold that was stopped (scrolling, Esc) does nothing when the finger lets go later, and asks nothing', () => {
    const { state, effects } = run([{ type: 'press', via: 'pointer', at: 0 }, { type: 'cancel' }, { type: 'tick', at: 600 }, { type: 'release', at: 900 }], { ...HOLD, fallback: true });
    expect(state).toEqual(IDLE);
    expect(effects).toEqual(['cancel']);
  });
  it('a held key works like a held pointer (Enter / Space held down)', () => {
    const { state, effects } = run([{ type: 'press', via: 'key', at: 0 }, { type: 'tick', at: 600 }]);
    expect(state.kind).toBe('done');
    expect(effects).toEqual(['confirm']);
  });
  it('a second press while held changes nothing; done is final until reset', () => {
    const held = run([{ type: 'press', via: 'pointer', at: 0 }, { type: 'press', via: 'key', at: 100 }]).state;
    expect(held).toEqual({ kind: 'holding', via: 'pointer', since: 0 });
    const done = run([{ type: 'press', via: 'pointer', at: 0 }, { type: 'tick', at: 600 }, { type: 'press', via: 'pointer', at: 700 }, { type: 'click', at: 800 }]);
    expect(done.state.kind).toBe('done');
    expect(done.effects).toEqual(['confirm']);
    expect(holdStep(done.state, { type: 'reset' }, HOLD).state).toEqual(IDLE);
  });
});

describe('holdMachine: the keyboard / screen-reader fallback (a single press)', () => {
  const withDialog = { ...HOLD, fallback: true };
  it('a tap (shorter than 250 ms) opens the app dialog when there is one', () => {
    const { state, effects } = run([{ type: 'press', via: 'key', at: 0 }, { type: 'release', at: 80 }], withDialog);
    expect(state).toEqual(IDLE);
    expect(effects).toEqual(['fallback']);
  });
  it('a click with no press seen (a screen reader) opens the dialog too', () => {
    expect(run([{ type: 'click', at: 0 }], withDialog).effects).toEqual(['fallback']);
  });
  it('without a dialog a tap arms a two-step: the second press confirms', () => {
    const tap = run([{ type: 'press', via: 'pointer', at: 0 }, { type: 'release', at: 100 }]);
    expect(tap.state).toEqual({ kind: 'armed', since: 100 });
    expect(tap.effects).toEqual(['arm']);
    expect(holdProgress(tap.state, 200, HOLD)).toBe(1);
    const second = run([{ type: 'press', via: 'pointer', at: 900 }, { type: 'release', at: 950 }], HOLD, tap.state);
    expect(second.state.kind).toBe('done');
    expect(second.effects).toEqual(['confirm']);
    expect(run([{ type: 'click', at: 900 }], HOLD, tap.state).effects).toEqual(['confirm']);
  });
  it('an armed seal lapses after 5 s or when focus leaves; a pointer sliding off keeps it armed', () => {
    const armed: HoldState = { kind: 'armed', since: 0 };
    expect(run([{ type: 'tick', at: 4999 }], HOLD, armed).state).toEqual(armed);
    expect(run([{ type: 'tick', at: 5000 }], HOLD, armed)).toEqual({ state: IDLE, effects: ['disarm'] });
    expect(run([{ type: 'blur' }], HOLD, armed)).toEqual({ state: IDLE, effects: ['disarm'] });
    expect(run([{ type: 'press', via: 'pointer', at: 10 }, { type: 'cancel' }], HOLD, armed).state).toEqual(armed);
  });
  it('the tap boundary: 249 ms is a tap, 250 ms an early release', () => {
    expect(run([{ type: 'press', via: 'key', at: 0 }, { type: 'release', at: 249 }], withDialog).effects).toEqual(['fallback']);
    expect(run([{ type: 'press', via: 'key', at: 0 }, { type: 'release', at: 250 }], withDialog).effects).toEqual(['cancel']);
  });
});

describe('holdMachine: reduced motion = a two-step confirm, never a hold', () => {
  const reduced = { ...HOLD, twoStep: true, fallback: true };
  it('holding does nothing and the ring does not grow', () => {
    const { state, effects } = run([{ type: 'press', via: 'pointer', at: 0 }, { type: 'tick', at: 600 }, { type: 'tick', at: 5000 }], reduced);
    expect(state.kind).toBe('holding');
    expect(effects).toEqual([]);
    expect(holdProgress(state, 5000, reduced)).toBe(0);
  });
  it('the first press arms (even a long one, even with a dialog on offer), the second confirms', () => {
    const first = run([{ type: 'press', via: 'pointer', at: 0 }, { type: 'release', at: 2000 }], reduced);
    expect(first.state).toEqual({ kind: 'armed', since: 2000 });
    expect(first.effects).toEqual(['arm']);
    const second = run([{ type: 'press', via: 'key', at: 2500 }, { type: 'release', at: 2600 }], reduced, first.state);
    expect(second.effects).toEqual(['confirm']);
  });
  it('a screen reader click arms, then confirms', () => {
    expect(run([{ type: 'click', at: 0 }, { type: 'click', at: 100 }], reduced).effects).toEqual(['arm', 'confirm']);
  });
});

describe('createHoldMachine: the driver and its timers (fake timers)', () => {
  afterEach(() => vi.useRealTimers());
  it('confirms 600 ms into a hold without a release', () => {
    vi.useFakeTimers();
    const onConfirm = vi.fn();
    const m = createHoldMachine({}, { onConfirm });
    m.send({ type: 'press', via: 'pointer', at: Date.now() });
    vi.advanceTimersByTime(599);
    expect(onConfirm).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(m.state().kind).toBe('done');
    vi.advanceTimersByTime(1500); // the closed ring rests, then the seal is ready again
    expect(m.state()).toEqual(IDLE);
  });
  it('an early release stops the timer: no confirm, ever', () => {
    vi.useFakeTimers();
    const onConfirm = vi.fn();
    const changes: string[] = [];
    const m = createHoldMachine({}, { onConfirm, onChange: (s) => changes.push(s.kind) });
    m.send({ type: 'press', via: 'pointer', at: Date.now() });
    vi.advanceTimersByTime(400);
    expect(m.send({ type: 'release', at: Date.now() })).toBe('cancel');
    vi.advanceTimersByTime(5000);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(changes).toEqual(['holding', 'idle']);
  });
  it('a quick key press calls the fallback (the dialog), not confirm', () => {
    vi.useFakeTimers();
    const onConfirm = vi.fn();
    const onFallback = vi.fn();
    const m = createHoldMachine({ fallback: true }, { onConfirm, onFallback });
    m.send({ type: 'press', via: 'key', at: Date.now() });
    vi.advanceTimersByTime(100);
    m.send({ type: 'release', at: Date.now() });
    vi.advanceTimersByTime(2000);
    expect(onFallback).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });
  it('reduced motion: arm, then the arm lapses after 5 s', () => {
    vi.useFakeTimers();
    const effects: string[] = [];
    const m = createHoldMachine({ twoStep: true }, { onEffect: (e) => effects.push(e) });
    m.send({ type: 'click', at: Date.now() });
    vi.advanceTimersByTime(4999);
    expect(m.state().kind).toBe('armed');
    vi.advanceTimersByTime(1);
    expect(m.state()).toEqual(IDLE);
    expect(effects).toEqual(['arm', 'disarm']);
  });
  it('switching to reduced motion mid-hold drops the hold', () => {
    vi.useFakeTimers();
    const onConfirm = vi.fn();
    const m = createHoldMachine({}, { onConfirm });
    m.send({ type: 'press', via: 'pointer', at: Date.now() });
    m.configure({ twoStep: true });
    vi.advanceTimersByTime(1000);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(m.state()).toEqual(IDLE);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// the expiry maths

describe('expiry: time left, the rule, the clock', () => {
  it('the knock window is the room library’s handshake window (150 s), not a copy', () => {
    expect(KNOCK_WINDOW_MS).toBe(HANDSHAKE_TIMEOUT_MS);
    expect(KNOCK_WINDOW_MS).toBe(150_000);
  });
  it('the design’s two lines: a knock 23 s old reads 2:07 at .85; a remote ask 14 s old (45 s window) reads 0:31 at .69', () => {
    const since = 1_000_000;
    expect(formatLeft(expiryLeftMs(since, KNOCK_WINDOW_MS, since + 23_000))).toBe('2:07');
    expect(expiryFraction(since, KNOCK_WINDOW_MS, since + 23_000)).toBeCloseTo(0.8467, 4);
    expect(formatLeft(expiryLeftMs(since, 45_000, since + 14_000))).toBe('0:31');
    expect(expiryFraction(since, 45_000, since + 14_000)).toBeCloseTo(0.6889, 4);
  });
  it('clamps: never more than the window (a clock behind `since`), never below 0', () => {
    expect(expiryLeftMs(1000, 150_000, 0)).toBe(150_000);
    expect(expiryFraction(1000, 150_000, 0)).toBe(1);
    expect(expiryLeftMs(0, 150_000, 200_000)).toBe(0);
    expect(expiryFraction(0, 150_000, 200_000)).toBe(0);
    expect(isExpired(0, 150_000, 150_000)).toBe(true);
    expect(isExpired(0, 150_000, 149_999)).toBe(false);
  });
  it('bad input reads as expired, never NaN', () => {
    expect(expiryLeftMs(Number.NaN, 150_000, 0)).toBe(0);
    expect(expiryFraction(0, 0, 0)).toBe(0);
    expect(expiryFraction(0, -5, 0)).toBe(0);
    expect(formatLeft(Number.NaN)).toBe('0:00');
  });
  it('m:ss rounds up: it reads 0:01 until the last second is gone', () => {
    expect(formatLeft(127_000)).toBe('2:07');
    expect(formatLeft(126_001)).toBe('2:07');
    expect(formatLeft(126_000)).toBe('2:06');
    expect(formatLeft(999)).toBe('0:01');
    expect(formatLeft(1)).toBe('0:01');
    expect(formatLeft(0)).toBe('0:00');
    expect(formatLeft(-50)).toBe('0:00');
    expect(formatLeft(150_000)).toBe('2:30');
    expect(formatLeft(60_000)).toBe('1:00');
  });
  it('the clock ticks exactly when the printed m:ss changes', () => {
    expect(msToNextChange(127_400)).toBe(400);
    expect(msToNextChange(127_000)).toBe(1000);
    expect(msToNextChange(1)).toBe(1);
    expect(msToNextChange(0)).toBeNull();
    // after waiting that long, the printed value has moved on by one second
    for (const ms of [127_400, 127_000, 61_001, 1500]) expect(formatLeft(ms - msToNextChange(ms)!)).not.toBe(formatLeft(ms));
    for (const ms of [127_400, 127_000, 61_001, 1500]) expect(formatLeft(ms - msToNextChange(ms)! + 1)).toBe(formatLeft(ms));
  });
});

// ---------------------------------------------------------------------------------------------------------------
// one popover at a time

describe('popover store: one open at a time', () => {
  it('opening another closes the first, and tells every listener', () => {
    const store = createPopoverStore();
    const seen: Array<string | null> = [];
    store.subscribe(() => seen.push(store.current()));
    store.open('chat');
    expect(store.isOpen('chat')).toBe(true);
    store.open('title-menu');
    expect(store.isOpen('chat')).toBe(false);
    expect(store.isOpen('title-menu')).toBe(true);
    expect(seen).toEqual(['chat', 'title-menu']);
  });
  it('a late close from a replaced popover does not close the new one', () => {
    const store = createPopoverStore();
    store.open('chat');
    store.open('invite');
    store.close('chat');
    expect(store.current()).toBe('invite');
    store.close('invite');
    expect(store.current()).toBeNull();
  });
  it('toggle opens, toggles shut, and switches; close() with no id closes whatever is open', () => {
    const store = createPopoverStore();
    store.toggle('chat');
    expect(store.current()).toBe('chat');
    store.toggle('chat');
    expect(store.current()).toBeNull();
    store.toggle('chat');
    store.toggle('more');
    expect(store.current()).toBe('more');
    store.close();
    expect(store.current()).toBeNull();
  });
  it('no event when nothing changes; unsubscribe stops events', () => {
    const store = createPopoverStore();
    let n = 0;
    const off = store.subscribe(() => (n += 1));
    store.close('x');
    store.open('a');
    store.open('a');
    off();
    store.open('b');
    expect(n).toBe(1);
  });
  it('separate stores do not share state', () => {
    const a = createPopoverStore();
    const b = createPopoverStore();
    a.open('chat');
    expect(b.current()).toBeNull();
  });
});

describe('popover placement', () => {
  const viewport = { left: 0, top: 0, width: 1366, height: 800 };
  const strip = { left: 0, top: 760, width: 1366, height: 40 };
  const chatTab = { left: 1186, top: 766, width: 30, height: 25 }; // centre 1201, where the design draws the tip
  it('the chat popover: 16 px above the strip, 16 px from the right edge, tip on CHAT', () => {
    const p = placePopover({ anchor: chatTab, edge: strip, size: { width: 336, height: 424 }, bounds: viewport });
    expect(p).toEqual({ left: 1014, top: 320, side: 'top', tipLeft: 187 }); // `.apop{left:1014px;top:320px}`, `.tip{left:180px}` + 7
  });
  it('flips below when there is no room above, and back', () => {
    const tab = { left: 100, top: 40, width: 40, height: 24 };
    expect(placePopover({ anchor: tab, size: { width: 300, height: 200 }, bounds: viewport }).side).toBe('bottom');
    expect(placePopover({ anchor: tab, size: { width: 300, height: 200 }, bounds: viewport, side: 'bottom' }).top).toBe(80);
    const low = { left: 100, top: 700, width: 40, height: 24 };
    expect(placePopover({ anchor: low, size: { width: 300, height: 200 }, bounds: viewport, side: 'bottom' }).side).toBe('top');
  });
  it('keeps the margin on both sides and the tip off the corners', () => {
    const left = placePopover({ anchor: { left: 2, top: 700, width: 20, height: 20 }, size: { width: 300, height: 100 }, bounds: viewport });
    expect(left.left).toBe(16);
    expect(left.tipLeft).toBe(18);
    const start = placePopover({ anchor: { left: 500, top: 700, width: 40, height: 20 }, size: { width: 300, height: 100 }, bounds: viewport, align: 'start' });
    expect(start.left).toBe(500);
    expect(start.tipLeft).toBe(20);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// the Menu keyboard map

describe('menu keyboard map', () => {
  const items: MenuItemInfo[] = [
    { label: 'Pick another film…' },
    { label: 'Next in folder: Lantern Walk.mkv' },
    { label: 'Replace for everyone' },
    { label: 'Show it as well', disabled: true },
    { label: 'Stop showing…' },
  ];
  it('arrows move and wrap, skipping disabled items', () => {
    expect(menuKey('ArrowDown', 0, items)).toEqual({ kind: 'focus', index: 1 });
    expect(menuKey('ArrowDown', 2, items)).toEqual({ kind: 'focus', index: 4 });
    expect(menuKey('ArrowDown', 4, items)).toEqual({ kind: 'focus', index: 0 });
    expect(menuKey('ArrowUp', 0, items)).toEqual({ kind: 'focus', index: 4 });
    expect(menuKey('ArrowUp', 4, items)).toEqual({ kind: 'focus', index: 2 });
  });
  it('from nowhere, ArrowDown goes to the first and ArrowUp to the last', () => {
    expect(menuKey('ArrowDown', -1, items)).toEqual({ kind: 'focus', index: 0 });
    expect(menuKey('ArrowUp', -1, items)).toEqual({ kind: 'focus', index: 4 });
  });
  it('Home and End', () => {
    expect(menuKey('Home', 3, items)).toEqual({ kind: 'focus', index: 0 });
    expect(menuKey('End', 0, items)).toEqual({ kind: 'focus', index: 4 });
    const edgesOff = [{ label: 'a', disabled: true }, { label: 'b' }, { label: 'c', disabled: true }];
    expect(menuKey('Home', 1, edgesOff)).toEqual({ kind: 'focus', index: 1 });
    expect(menuKey('End', 1, edgesOff)).toEqual({ kind: 'focus', index: 1 });
  });
  it('Enter and Space activate the focused item (never a disabled one)', () => {
    expect(menuKey('Enter', 2, items)).toEqual({ kind: 'activate', index: 2 });
    expect(menuKey(' ', 0, items)).toEqual({ kind: 'activate', index: 0 });
    expect(menuKey('Enter', 3, items)).toBeNull();
    expect(menuKey('Enter', -1, items)).toBeNull();
  });
  it('Escape and Tab close', () => {
    expect(menuKey('Escape', 1, items)).toEqual({ kind: 'close' });
    expect(menuKey('Tab', 1, items)).toEqual({ kind: 'close' });
    expect(menuKey('Escape', -1, [])).toEqual({ kind: 'close' });
  });
  it('a letter jumps to the next item starting with it (case-free, wrapping, skipping disabled)', () => {
    expect(menuKey('s', 0, items)).toEqual({ kind: 'focus', index: 4 }); // "Show it as well" is disabled
    expect(menuKey('P', 4, items)).toEqual({ kind: 'focus', index: 0 });
    expect(menuKey('n', -1, items)).toEqual({ kind: 'focus', index: 1 });
    expect(menuKey('z', 0, items)).toBeNull();
  });
  it('other keys are not the menu’s; an empty menu does nothing', () => {
    expect(menuKey('ArrowRight', 0, items)).toBeNull();
    expect(menuKey('Shift', 0, items)).toBeNull();
    expect(menuKey('ArrowDown', -1, [])).toBeNull();
    expect(menuKey('ArrowDown', 0, [{ label: 'x', disabled: true }])).toBeNull();
  });
  it('the opening button: ArrowDown / Enter / Space start on the first item, ArrowUp on the last', () => {
    expect(menuButtonKey('ArrowDown')).toBe('first');
    expect(menuButtonKey('Enter')).toBe('first');
    expect(menuButtonKey(' ')).toBe('first');
    expect(menuButtonKey('ArrowUp')).toBe('last');
    expect(menuButtonKey('Escape')).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------------------------
// the Sheet focus trap

describe('sheet focus trap', () => {
  it('Tab on the last wraps to the first; Shift+Tab on the first wraps to the last', () => {
    expect(trapStep(5, 4, false)).toBe(0);
    expect(trapStep(5, 0, true)).toBe(4);
  });
  it('inside, the browser moves focus as usual', () => {
    expect(trapStep(5, 2, false)).toBeNull();
    expect(trapStep(5, 2, true)).toBeNull();
    expect(trapStep(5, 0, false)).toBeNull();
    expect(trapStep(5, 4, true)).toBeNull();
  });
  it('from the sheet itself (or outside) Tab enters at the first, Shift+Tab at the last', () => {
    expect(trapStep(5, -1, false)).toBe(0);
    expect(trapStep(5, -1, true)).toBe(4);
    expect(trapStep(5, 9, false)).toBe(0);
  });
  it('one focusable: it keeps focus either way; none: focus stays on the sheet', () => {
    expect(trapStep(1, 0, false)).toBe(0);
    expect(trapStep(1, 0, true)).toBe(0);
    expect(trapStep(0, -1, false)).toBe(-1);
    expect(trapStep(0, -1, true)).toBe(-1);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// motion

describe('motion: the reduced-motion gate, View Transitions, FLIP', () => {
  it('reduced motion always wins; then View Transitions; then FLIP; else instant', () => {
    expect(motionMode({ reduced: true, viewTransitions: true, flip: true })).toBe('instant');
    expect(motionMode({ reduced: false, viewTransitions: true, flip: true })).toBe('view-transition');
    expect(motionMode({ reduced: false, viewTransitions: false, flip: true })).toBe('flip');
    expect(motionMode({ reduced: false, viewTransitions: false, flip: false })).toBe('instant');
  });
  it('FLIP inverts the last box back onto the first', () => {
    const first = { left: 110, top: 70, width: 1146, height: 340 };
    const last = { left: 0, top: 688, width: 1366, height: 112 };
    const inv = flipInvert(first, last);
    expect(inv.x).toBe(110);
    expect(inv.y).toBe(-618);
    expect(inv.sx).toBeCloseTo(0.839, 3);
    expect(inv.sy).toBeCloseTo(3.036, 3);
    expect(flipTransform({ x: 1, y: 2, sx: 0.5, sy: 2 })).toBe('translate(1px, 2px) scale(0.5, 2)');
    expect(isIdentity(flipInvert(last, last))).toBe(true);
    expect(flipInvert(first, { ...last, width: 0 }).sx).toBe(1); // a collapsed box never divides by zero
  });
  it('without a window there is no reduced-motion setting and no ceremony to run', () => {
    expect(prefersReducedMotion()).toBe(false);
    expect(trigger(null, 'print')).toBe(false);
  });
  it('the design timings and the ceremony classes', () => {
    expect(DURATION).toMatchObject({ print: 420, cardToBand: 500, fold: 360, rise: 340, sheet: 300, popover: 250, slip: 400, hold: 600, burn: 1600 });
    expect(CEREMONY_CLASS).toEqual({ print: 'wt-print', fill: 'wt-num--rise', burn: 'wt-exp--burn' });
  });
});

// ---------------------------------------------------------------------------------------------------------------
// markup that carries meaning

describe('markup', () => {
  it('ExpiryRule: the rule is decoration; m:ss is a timer with " left"; scaleX = the share left', () => {
    const html = renderToStaticMarkup(<ExpiryRule since={0} windowMs={KNOCK_WINDOW_MS} now={23_000} />);
    expect(html).toContain('role="timer"');
    expect(html).toContain('2:07<span class="wt-sr"> left</span>');
    expect(html).toContain('--wt-left:0.8467');
    expect(html).toMatch(/class="wt-exp-trk" aria-hidden="true"/);
    const edge = renderToStaticMarkup(<ExpiryRule variant="edge" burn since={0} windowMs={45_000} now={14_000} />);
    expect(edge).not.toContain('role="timer"');
    expect(edge).toContain('wt-exp--burn');
  });
  it('LowerThird: a named group with the time left, a hollow stamp, the actions, +N', () => {
    const html = renderToStaticMarkup(
      <LowerThird
        kicker="AT THE DOOR"
        name="Meera"
        since={0}
        now={23_000}
        windowMs={KNOCK_WINDOW_MS}
        more={1}
        actions={
          <Button variant="ink" size="sm" cap>
            LET IN
          </Button>
        }
      />,
    );
    expect(html).toContain('role="group" aria-label="Meera, at the door, 2:07 left"');
    expect(html).toContain('wt-pst--hollow');
    expect(html).toContain('LET IN');
    expect(html).toContain('+1<span class="wt-sr"> more waiting</span>');
    expect(html).toContain('wt-lower--rise');
  });
  it('HoldSeal: named by its label, described by the hint and how to use it, a status for the arm', () => {
    const html = renderToStaticMarkup(<HoldSeal letter="A" label="Hold to make Asha the owner" hint="You keep your seat" onConfirm={() => undefined} onFallback={() => undefined} ring={0.4} />);
    expect(html).toMatch(/aria-labelledby="([^"]+)-l"/);
    expect(html).toContain('Press and hold until the ring closes, or press once for a confirm dialog.');
    expect(html).toContain('role="status"');
    expect(html).toContain('--wt-ring:40');
    expect(html).toContain('wt-seal--ring');
    const bare = renderToStaticMarkup(<HoldSeal icon="close" size={36} label="Hold to remove Asha" onConfirm={() => undefined} />);
    expect(bare).toContain('or press twice.');
    expect(bare).not.toContain('wt-seal--ring');
    expect(bare).toContain('--wt-seal-size:36px');
  });
  it('the wax blob is a closed 121-point path inside its 52 px box', () => {
    expect(WAX_PATH.startsWith('M')).toBe(true);
    expect(WAX_PATH.endsWith('Z')).toBe(true);
    const nums = WAX_PATH.slice(1, -1).split('L').flatMap((p) => p.split(' ').map(Number));
    expect(nums.length).toBe(242);
    expect(Math.min(...nums)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...nums)).toBeLessThanOrEqual(52);
  });
});
