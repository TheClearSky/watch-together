/**
 * Paper: the redesign's one surface. Grain + a 100deg light fall-off + a 4-step diagonal edge, in four
 * bodies: `card` (the hero, the invitation, the sheet), `slip` (lower thirds, popovers, mini cards), `band` (the
 * band and the strip) and `flat` (paper inside paper). Text on it is ink; kickers turn `kick-paper`.
 * Optional printed double rules (`rules`), inset as the design prints them.
 */
import type { CSSProperties, HTMLAttributes, ReactNode, Ref } from 'react';
import { cx } from './cx';
import { Rules, type RulesProps } from './Rules';

export type PaperBody = 'card' | 'slip' | 'band' | 'flat';
type PaperTag = 'div' | 'section' | 'article' | 'aside' | 'header' | 'footer' | 'span' | 'li' | 'form';

export interface PaperProps extends HTMLAttributes<HTMLElement> {
  as?: PaperTag;
  body?: PaperBody;
  /** Print the double rules: `true` = both, inset 28 px / 18 px; or the Rules props. */
  rules?: boolean | RulesProps;
  style?: CSSProperties;
  children?: ReactNode;
  /** React 19 passes a ref as a prop (a strip is a popover's edge) */
  ref?: Ref<HTMLElement>;
}

export function Paper({ as = 'div', body = 'card', rules, className, children, ref, ...rest }: PaperProps) {
  const Tag = as as 'div';
  return (
    <Tag ref={ref as Ref<HTMLDivElement> | undefined} className={cx('wt-paper', body !== 'card' && `wt-paper--${body}`, className)} {...rest}>
      {rules ? <Rules {...(rules === true ? {} : rules)} /> : null}
      {children}
    </Tag>
  );
}

/** An ink plate inside paper: text goes back to the dark-ground colours. */
export function OnInk({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('wt-on-ink', className)} {...rest} />;
}
