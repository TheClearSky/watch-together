/**
 * Printed rules: the thick-thin double rule printed ON paper, inset from its edge (28 px sides, 18 px from
 * the top / bottom by default; a full-bleed band keeps only its top rule, edge to edge). Also the printed
 * diamond that separates names and statements, and the single hairline. Decoration: aria-hidden.
 */
import type { CSSProperties } from 'react';
import { cx } from './cx';

export interface RulesProps {
  /** Which rules to print. Default both. */
  edge?: 'top' | 'bottom' | 'both';
  /** Inset from the left and right edges, px (default 28). */
  x?: number;
  /** Inset from the top / bottom edge, px (default 18). */
  y?: number;
  /** Edge to edge (a full-bleed band's top rule). */
  full?: boolean;
}

export function Rules({ edge = 'both', x, y, full = false }: RulesProps) {
  const style = {
    ...(x === undefined ? {} : { '--wt-rules-x': `${x}px` }),
    ...(y === undefined ? {} : { '--wt-rules-y': `${y}px` }),
  } as CSSProperties;
  return (
    <>
      {edge !== 'bottom' ? <i className={cx('wt-rules wt-rules--top', full && 'wt-rules--full')} style={style} aria-hidden="true" /> : null}
      {edge !== 'top' ? <i className={cx('wt-rules wt-rules--bot', full && 'wt-rules--full')} style={style} aria-hidden="true" /> : null}
    </>
  );
}

/** The printed diamond (5 px, ink; `tight` between names, `dark` on night grounds). */
export function Diamond({ tight = false, dark = false, className }: { tight?: boolean; dark?: boolean; className?: string }) {
  return <i className={cx('wt-dia', tight && 'wt-dia--tight', dark && 'wt-dia--dark', className)} aria-hidden="true" />;
}

/** The one hairline on paper (17.5:1). */
export function Hair({ className, style }: { className?: string; style?: CSSProperties }) {
  return <i className={cx('wt-hair', className)} style={{ display: 'block', ...style }} aria-hidden="true" />;
}
