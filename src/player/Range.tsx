import type { ComponentPropsWithRef, CSSProperties } from 'react';
import { cx } from '../ui';

type RangeProps = Omit<ComponentPropsWithRef<'input'>, 'type' | 'min' | 'max' | 'value'> & {
  min?: number;
  max: number;
  value: number;
  /** `seek` carries the diamond; `level` (a volume) is a plain filled rule. */
  look: 'seek' | 'level';
};

/** A slider drawn as a printed rule: a thin track, a paper (or ink) fill up to
 *  the value. A native range underneath, so keys and screen readers work. */
function Range({ look, min = 0, max, value, className, style, ...rest }: RangeProps) {
  const at = max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0;
  return (
    <input
      type='range'
      min={min}
      max={max}
      value={value}
      className={cx('wt-range', `wt-range--${look}`, className)}
      style={{ '--wt-range-at': at, ...style } as CSSProperties}
      {...rest}
    />
  );
}

export { Range };
export type { RangeProps };
