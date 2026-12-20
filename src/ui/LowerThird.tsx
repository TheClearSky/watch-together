/**
 * LowerThird : a request on a paper slip that RISES above the folded strip (only while the band is
 * folded; unfolded, the same request is printed in the line of names). A hollow stamp, the kicker (AT THE DOOR),
 * the name, the actions (LET IN · NOT NOW), the clock as an outlined numeral, and the burning expiry rule along
 * its foot. One at a time, the oldest first; `more` prints `+N` on its edge for the ones waiting behind it.
 *
 * Place it inside `LowerThirdZone` (16 px above a 40 px strip, 24 px in from the left), or position it yourself.
 * On mount it rises (0.34 s) and its rule burns from full to the time left (1.6 s, 0.1 s after the rise starts);
 * neither runs under reduced motion.
 */
import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';
import { ExpiryRule, useExpiryNow } from './ExpiryRule';
import { expiryLeftMs, formatLeft } from './expiry';
import { Kicker } from './Kicker';
import { Numeral } from './Numeral';
import { Stamp } from './Stamp';

export interface LowerThirdProps {
  /** AT THE DOOR, ASKS FOR THE REMOTE … */
  kicker: string;
  /** the person, as printed (Meera) */
  name: string;
  /** default: a hollow stamp from the name (someone at the door has an unprinted plate) */
  stamp?: ReactNode;
  since: number;
  windowMs: number;
  /** drive the time from outside (tests, the gallery) */
  now?: number;
  /** LET IN · NOT NOW (Button sm cap) */
  actions: ReactNode;
  /** print the time small beside the name, as a phone has it (default: a large numeral after the buttons) */
  clock?: 'numeral' | 'beside';
  /** how many more requests wait behind this one */
  more?: number;
  /** rise + burn on mount (default true) */
  rise?: boolean;
  onExpire?: () => void;
  className?: string;
  style?: CSSProperties;
}

export function LowerThird({ kicker, name, stamp, since, windowMs, now: controlled, actions, clock = 'numeral', more = 0, rise = true, onExpire, className, style }: LowerThirdProps) {
  const now = useExpiryNow(since, windowMs, controlled);
  const left = formatLeft(expiryLeftMs(since, windowMs, now));
  return (
    <div
      className={cx('wt-paper wt-paper--slip wt-lower', rise && 'wt-lower--rise', className)}
      style={style}
      role="group"
      aria-label={`${name}, ${kicker.toLowerCase()}, ${left} left`}
    >
      {stamp ?? <Stamp name={name} hollow />}
      <div className="wt-lower-w">
        <Kicker>{kicker}</Kicker>
        {clock === 'beside' ? (
          <p className="wt-lower-n wt-lower-n--beside">
            <span>{name}</span> <small aria-hidden="true">· {left}</small>
          </p>
        ) : (
          <p className="wt-lower-n">{name}</p>
        )}
      </div>
      {actions}
      {clock === 'numeral' ? (
        <div className="wt-lower-c">
          <Numeral size="t5" fill={0}>
            {left}
          </Numeral>
        </div>
      ) : null}
      <ExpiryRule variant="edge" since={since} windowMs={windowMs} now={now} burn={rise} burnDelay={0.1} onExpire={onExpire} />
      {more > 0 ? (
        <span className="wt-lower-more">
          +{more}
          <span className="wt-sr"> more waiting</span>
        </span>
      ) : null}
    </div>
  );
}

/** Where lower thirds stand: 24 px in, 16 px above the strip (override `--wt-lower-above` for another edge). */
export function LowerThirdZone({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('wt-lower-zone', className)} {...rest} />;
}
