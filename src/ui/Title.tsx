/**
 * Title: Shippori Mincho B1 800, squeezed `scaleX(.76)` at 40 px and above, `.86` from 22 to 39 px, never
 * squeezed below 22 px (`squeeze.ts`). The factor is read from the COMPUTED size, so a title follows the phone
 * ladder (46 px desktop → 30 px phone changes .76 → .86). A transform keeps the layout box wide, so after
 * `document.fonts.ready` (and on every font load and ladder switch) the box is collapsed by a measured negative
 * right margin: the design's `fit()`.
 *
 * `print` runs the print wipe (0.42 s, 7 steps) when the title mounts; remount it (a `key`) to print a new title.
 * Never under reduced motion; the resting state has no clip.
 */
import { useLayoutEffect, useRef, type CSSProperties, type HTMLAttributes } from 'react';
import { cx } from './cx';
import { squeezeFor, squeezeMargin } from './squeeze';

export type TitleSize = 't4' | 't22' | 't5' | 't6' | 't7';

export interface TitleProps extends HTMLAttributes<HTMLElement> {
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'span';
  size: TitleSize;
  /** Run the print wipe on mount. */
  print?: boolean;
  /** Delay before the wipe starts, seconds (a ceremony's sequence). */
  printDelay?: number;
}

export function Title({ as = 'span', size, print = false, printDelay, className, style, children, ...rest }: TitleProps) {
  const ref = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let live = true;
    const fit = () => {
      if (!live) return;
      const factor = squeezeFor(parseFloat(getComputedStyle(el).fontSize));
      el.style.transform = factor < 1 ? `scaleX(${factor})` : '';
      el.style.marginRight = factor < 1 ? `${squeezeMargin(el.offsetWidth, factor)}px` : '';
    };
    fit();
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    void fonts?.ready.then(fit);
    fonts?.addEventListener('loadingdone', fit);
    const ladder = typeof matchMedia === 'function' ? matchMedia('(max-width: 767px)') : undefined;
    ladder?.addEventListener('change', fit);
    return () => {
      live = false;
      fonts?.removeEventListener('loadingdone', fit);
      ladder?.removeEventListener('change', fit);
    };
  }, [children, size]);

  const Tag = as as 'span';
  const merged = printDelay === undefined ? style : ({ ...style, '--wt-print-delay': `${printDelay}s` } as CSSProperties);
  return (
    <Tag ref={ref} className={cx('wt-title', `wt-title--${size}`, print && 'wt-print', className)} style={merged} {...rest}>
      {children}
    </Tag>
  );
}
