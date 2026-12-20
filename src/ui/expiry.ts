/**
 * The expiry maths behind every burning rule: a request made at `since` lives `windowMs`; the rule's
 * scaleX is the share of that window still left, and the clock prints it as m:ss, rounded UP (it reads 0:01 until
 * the last second is gone, never 0:00 while the request can still be answered).
 *
 * The windows are the app's own, never retyped here:
 *   KNOCK_WINDOW_MS   the room library's handshake window (easy-peer-room `HANDSHAKE_TIMEOUT_MS`, 150 s): a knock
 *                     nobody answers is dropped by the server side then
 *   the remote ask    `shareController.ts` CONTROL_WAIT_MS (45 s); exposed with the request's `since` and
 *                     passes it in as `windowMs`
 */
export { HANDSHAKE_TIMEOUT_MS as KNOCK_WINDOW_MS } from '@theclearsky/easy-peer-room';

const valid = (n: number) => typeof n === 'number' && Number.isFinite(n);

/** Milliseconds left, clamped to [0, windowMs]. A clock running behind `since` never reads more than the window. */
export function expiryLeftMs(since: number, windowMs: number, now: number): number {
  if (!valid(since) || !valid(windowMs) || !valid(now) || windowMs <= 0) return 0;
  return Math.min(windowMs, Math.max(0, since + windowMs - now));
}

/** The share of the window left, 0..1: the rule's scaleX. */
export function expiryFraction(since: number, windowMs: number, now: number): number {
  if (!valid(windowMs) || windowMs <= 0) return 0;
  return expiryLeftMs(since, windowMs, now) / windowMs;
}

export function isExpired(since: number, windowMs: number, now: number): boolean {
  return expiryLeftMs(since, windowMs, now) <= 0;
}

/** m:ss, whole seconds rounded up: 127 000 ms → "2:07", 126 001 → "2:07", 999 → "0:01", 0 → "0:00". */
export function formatLeft(ms: number): string {
  const s = valid(ms) && ms > 0 ? Math.ceil(ms / 1000) : 0;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** How long until the printed m:ss changes (the clock's next tick); null once nothing is left. */
export function msToNextChange(ms: number): number | null {
  if (!valid(ms) || ms <= 0) return null;
  const rest = ms % 1000;
  return rest === 0 ? 1000 : rest;
}
