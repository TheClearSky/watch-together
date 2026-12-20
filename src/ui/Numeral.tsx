/**
 * Numeral: an outlined Shippori numeral with an ink fill rising from its foot. ONE element (text stroke + a
 * `background-clip:text` gradient on `--wt-fill`), so no clipped duplicate can leave a crescent.
 * The fill (0..1) must mean something true (`numeralFill.ts`): the film's progress, the knock's age, full, empty.
 * Always aria-hidden: put the meaning in the kicker beside it ("3 HERE", "NOBODY YET").
 * `rise` animates the fill from empty when it mounts (1.2 s); never under reduced motion.
 */
import type { CSSProperties, ReactNode } from 'react';
import { cx } from './cx';
import { fillPercent } from './numeralFill';

export type NumeralSize = 't22' | 't5' | 't6' | 't7';

export interface NumeralProps {
  children: ReactNode;
  size: NumeralSize;
  /** 0..1, default 1 (full). */
  fill?: number;
  /** `gold` only on an ink strap or on black. */
  tone?: 'ink' | 'gold';
  rise?: boolean;
  /** Seconds before the rise starts. */
  riseDelay?: number;
  /** No padding (the strip's inline count). */
  tight?: boolean;
  className?: string;
  style?: CSSProperties;
}

export function Numeral({ children, size, fill = 1, tone = 'ink', rise = false, riseDelay, tight = false, className, style }: NumeralProps) {
  const vars = {
    '--wt-to': fillPercent(fill),
    ...(riseDelay === undefined ? {} : { '--wt-rise-delay': `${riseDelay}s` }),
    ...style,
  } as CSSProperties;
  return (
    <span
      className={cx('wt-num', `wt-num--${size}`, tone === 'gold' && 'wt-num--gold', rise && 'wt-num--rise', tight && 'wt-num--tight', className)}
      style={vars}
      aria-hidden="true"
    >
      {children}
    </span>
  );
}
