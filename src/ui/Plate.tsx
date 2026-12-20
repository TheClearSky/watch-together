/**
 * Plate: a short status printed on a plate.
 *   ink    an ink plate with a paper hairline, Barlow capitals: `SHOWING · 1 ON STREAM` (30 px; `sm` 24 px, t1,
 *          the folded strip). Reads on paper and on dark alike.
 *   night  a night label plate with the dark edge, sentence case: `Start when your people are in`.
 * Text never sits on the film without a plate.
 */
import type { HTMLAttributes } from 'react';
import { cx } from './cx';
import { Icon, type IconName } from './icons';

export interface PlateProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: 'ink' | 'night';
  size?: 'md' | 'sm';
  icon?: IconName;
}

export function Plate({ tone = 'ink', size = 'md', icon, className, children, ...rest }: PlateProps) {
  return (
    <span className={cx('wt-plate', tone === 'night' && 'wt-plate--night', size === 'sm' && 'wt-plate--sm', className)} {...rest}>
      {icon ? <Icon name={icon} size={14} /> : null}
      {children}
    </span>
  );
}
