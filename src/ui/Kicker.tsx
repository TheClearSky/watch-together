/**
 * Kicker: Barlow Condensed 800 at t1, tracked .22em, capitals. Muted on dark; `kick-paper` (13.45:1) inside
 * Paper automatically, or forced with `tone`.
 */
import type { HTMLAttributes } from 'react';
import { cx } from './cx';

export interface KickerProps extends HTMLAttributes<HTMLElement> {
  as?: 'p' | 'span' | 'div' | 'h1' | 'h2' | 'h3' | 'h4' | 'label';
  /** `auto` (default) follows the surface; `paper` / `dark` force the colour. */
  tone?: 'auto' | 'paper' | 'dark';
}

export function Kicker({ as = 'p', tone = 'auto', className, ...rest }: KickerProps) {
  const Tag = as as 'p';
  return <Tag className={cx('wt-kicker', tone !== 'auto' && `wt-kicker--${tone}`, className)} {...rest} />;
}
