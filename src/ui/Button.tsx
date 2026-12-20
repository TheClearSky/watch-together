/**
 * Button. Seven looks, as the design prints them:
 *   gold      the ONE gold primary per screen, on dark only (48 px)
 *   dark      night with a 1 px edge (3.77:1), on dark
 *   ink       the primary ON paper
 *   line      an outlined secondary on paper
 *   wax       the destructive confirm plate (white on wax, 9.04:1)
 *   act       an underlined text action on paper (`danger` = red ink)
 *   act-dark  an underlined text action on dark
 * Sizes: md (40 px; 44 on phones), sm (32 px, t2), xs (the 24 px in-line button of the line of names, with a 40 px
 * hit area). `cap` sets Barlow capitals. A disabled button keeps its contrast and must say why beside it.
 */
import type { ComponentPropsWithRef } from 'react';
import { cx } from './cx';
import { Icon, type IconName, type IconSize } from './icons';

export type ButtonVariant = 'gold' | 'dark' | 'ink' | 'line' | 'wax' | 'act' | 'act-dark';

export interface ButtonProps extends ComponentPropsWithRef<'button'> {
  variant: ButtonVariant;
  size?: 'md' | 'sm' | 'xs';
  cap?: boolean;
  /** Text actions only: red ink (destructive words on paper). */
  danger?: boolean;
  /** An icon before the words (buttons) … */
  icon?: IconName;
  /** … or after them (text actions: `More ways ⌄`, `Back to tonight's card ›`). */
  iconAfter?: IconName;
  /** Default: 20 on buttons, 14 on text actions and sm / xs buttons. */
  iconSize?: IconSize;
}

export function Button({ variant, size = 'md', cap = false, danger = false, icon, iconAfter, iconSize, className, type = 'button', children, ...rest }: ButtonProps) {
  const text = variant === 'act' || variant === 'act-dark';
  const glyph: IconSize = iconSize ?? (text || size !== 'md' ? 14 : 20);
  const cls = text
    ? cx(variant === 'act' ? 'wt-act' : 'wt-act-dark', cap && 'wt-act--cap', danger && variant === 'act' && 'wt-act--danger', className)
    : cx('wt-btn', `wt-btn--${variant}`, size !== 'md' && `wt-btn--${size}`, cap && 'wt-btn--cap', className);
  return (
    <button type={type} className={cls} {...rest}>
      {icon ? <Icon name={icon} size={glyph} /> : null}
      {children}
      {iconAfter ? <Icon name={iconAfter} size={glyph} /> : null}
    </button>
  );
}
