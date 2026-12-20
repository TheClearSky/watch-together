import { useEffect, useRef, useState } from 'react';
import { trigger, useReducedMotion, prefersReducedMotion } from '../ui/motion';
import { afterFirstPaint, inLine } from './stage3d/pace';

/**
 * How long the card waits for the ink before it prints the title itself, ms.
 * After that the ink, when it comes, passes over the print.
 */
const HOLD_MS = 900;
/** The narrow card, as in start.css. */
const NARROW_PX = 720;

/** The title is written once per visit; coming back finds it printed. */
let written = false;
/** This browser cannot draw it (see openGl): never wait for it again. */
let unavailable = false;

const inkCanCome = () =>
  typeof document !== 'undefined' && !document.hidden && typeof WebGL2RenderingContext !== 'undefined' && !prefersReducedMotion() && !written && !unavailable;

/**
 * Writes the start card's title in wet ink (stage3d/wetTitle.ts), over the
 * page's own heading. The heading is always in the page; while the ink stands
 * in for it, or is expected any moment, it is only transparent, so nothing
 * moves, shows twice or disappears. Any failure leaves it printed.
 *
 * The state sits in `data-ink` on the title's box and is changed right there,
 * in the same frame the ink is drawn.
 */
function useWetTitle() {
  const card = useRef<HTMLElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const titleBox = useRef<HTMLDivElement>(null);
  const [heldAtFirst] = useState(inkCanCome);
  const still = useReducedMotion();

  useEffect(() => {
    const box = titleBox.current;
    const title = box?.querySelector('h1');
    const host = paper.current;
    if (!card.current || !box || !title || !host) return;
    const at = card.current;
    let over = false;
    let sheet: { dispose(): void } | null = null;

    const print = () => {
      clearTimeout(waiting);
      if (box.dataset.ink !== 'held') return;
      delete box.dataset.ink;
      trigger(title, 'print');
    };
    const waiting = window.setTimeout(print, HOLD_MS);

    void afterFirstPaint()
      .then(() =>
        inLine(async () => {
          if (over) return;
          const { createWetTitle } = await import('./stage3d');
          if (over) return;
          const made = await createWetTitle({
            card: at,
            title,
            host,
            narrow: at.clientWidth < NARROW_PX,
            still,
            claimTitle: () => {
              clearTimeout(waiting);
              const how = still || written ? 'none' : box.dataset.ink === 'held' ? 'blank' : 'printed';
              if (how !== 'none') written = true;
              return how;
            },
            onWet: () => (box.dataset.ink = 'wet'),
            onDry: () => delete box.dataset.ink,
          });
          if (!made) unavailable = true;
          if (over) made?.dispose();
          else sheet = made;
        }),
      )
      .catch((error: unknown) => {
        unavailable = true;
        console.warn('[start] the title stays printed:', error);
      })
      .then(() => {
        if (!sheet) print();
      });

    return () => {
      over = true;
      clearTimeout(waiting);
      sheet?.dispose();
      delete box.dataset.ink;
    };
  }, [still]);

  return { card, paper, titleBox, ink: heldAtFirst ? ('held' as const) : undefined };
}

export { useWetTitle };
