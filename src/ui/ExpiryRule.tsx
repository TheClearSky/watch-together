/**
 * ExpiryRule: how long a request has left, driven by time. The rule's scaleX is the share of `windowMs`
 * left since `since` (`expiry.ts`), updated on each change of the printed m:ss; under full motion it glides
 * between ticks (a 1 s linear transition), under reduced motion it steps.
 *
 *   variant `line`  the m:ss and a 44 px rule, inside a line of names (`2:07 ——`)
 *   variant `edge`  a 3 px rule along the foot of its (positioned) parent: the lower third
 *   burn            on arrival the rule burns from full down to the time left (1.6 s, the design's `a-burn`)
 *
 * The rule is decoration (aria-hidden). The line's m:ss is a `timer` with " left" for screen readers; it never
 * announces itself every second.
 */
import { useEffect, useState, type CSSProperties } from 'react';
import { cx } from './cx';
import { expiryFraction, expiryLeftMs, formatLeft, msToNextChange } from './expiry';

/**
 * The time to draw a request at: `controlled` when the caller drives it (a lower third shares one clock between
 * its numeral and its rule; the gallery freezes it), else the wall clock, re-read whenever the printed m:ss changes.
 */
export function useExpiryNow(since: number, windowMs: number, controlled?: number): number {
  const [now, setNow] = useState(() => controlled ?? Date.now());
  useEffect(() => {
    if (controlled !== undefined) return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const at = Date.now();
      setNow(at);
      const wait = msToNextChange(expiryLeftMs(since, windowMs, at));
      if (wait !== null) timer = setTimeout(tick, wait + 1);
    };
    tick();
    return () => clearTimeout(timer);
  }, [since, windowMs, controlled]);
  return controlled ?? now;
}

export interface ExpiryRuleProps {
  /** when the request was made (ms, the app's clock) */
  since: number;
  /** how long it lives (the knock: KNOCK_WINDOW_MS; the remote ask: the app's window) */
  windowMs: number;
  /** drive the time from outside (see `useExpiryNow`) */
  now?: number;
  variant?: 'line' | 'edge';
  /** print the m:ss before a `line` rule (default true) */
  showTime?: boolean;
  burn?: boolean;
  /** seconds before the burn starts (the lower third burns 0.1 s after it starts rising) */
  burnDelay?: number;
  /** called once when the time runs out */
  onExpire?: () => void;
  className?: string;
}

export function ExpiryRule({ since, windowMs, now: controlled, variant = 'line', showTime = true, burn = false, burnDelay, onExpire, className }: ExpiryRuleProps) {
  const now = useExpiryNow(since, windowMs, controlled);
  const leftMs = expiryLeftMs(since, windowMs, now);
  const fraction = expiryFraction(since, windowMs, now);
  const expired = leftMs <= 0;
  useEffect(() => {
    if (expired) onExpire?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the moment it runs out
  }, [expired]);
  const style = {
    '--wt-left': Number(fraction.toFixed(4)),
    ...(burnDelay === undefined ? {} : { '--wt-burn-delay': `${burnDelay}s` }),
  } as CSSProperties;
  const rule = (
    <span className="wt-exp-trk" aria-hidden="true">
      <i className="wt-exp-rule" />
    </span>
  );
  return (
    <span className={cx('wt-exp', `wt-exp--${variant}`, burn && 'wt-exp--burn', expired && 'wt-exp--out', className)} style={style} data-left={fraction.toFixed(3)}>
      {variant === 'line' && showTime ? (
        <span className="wt-exp-t" role="timer">
          {formatLeft(leftMs)}
          <span className="wt-sr"> left</span>
        </span>
      ) : null}
      {rule}
    </span>
  );
}
