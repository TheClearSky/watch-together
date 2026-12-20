/**
 * Field: a text input in one of two inks.
 *   dark   night fill, a 1 px `#6b6880` inset edge (3.77:1), on-dark text, muted placeholder (44 px)
 *   paper  no fill, an ink underline, ink text, soft placeholder (44 px)
 * Give it an `aria-label` or a <label>; the focus ring is crystal on dark, ink on paper.
 */
import type { ComponentPropsWithRef } from 'react';
import { cx } from './cx';

export interface FieldProps extends ComponentPropsWithRef<'input'> {
  tone?: 'dark' | 'paper';
}

export function Field({ tone = 'dark', className, type = 'text', ...rest }: FieldProps) {
  return <input type={type} className={cx(tone === 'paper' ? 'wt-field-paper wt-on-paper' : 'wt-field', className)} {...rest} />;
}
