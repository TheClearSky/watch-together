import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { useReducedMotion } from '../ui/motion';
import { afterFirstPaint, idle, inLine } from './stage3d/pace';

/** Everything on the first screen that is read or pressed: the lanterns keep clear of it. */
const WORDS =
  '.st-hero, .st-row > *, .st-alert, .st-drop, .st-film, .st-nobody, .st-roomacts > *, .st-recents-k, .st-recent > .wt-kicker, .st-mini, .st-more-rooms, .st-nofilms, .st-cue';

/** The layer behind the first screen: dim paper lanterns, drifting. Empty where they cannot be drawn. */
function LanternBackdrop({ page }: { page: RefObject<HTMLElement | null> }) {
  const host = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();

  useEffect(() => {
    const at = host.current;
    const screen = at?.parentElement;
    const scroller = page.current;
    if (!at || !screen || !scroller) return;
    let over = false;
    let sky: { dispose(): void } | null = null;
    void afterFirstPaint()
      .then(() => idle()) // the card's title goes first
      .then(() =>
        inLine(async () => {
          if (over) return;
          const { createLanternSky } = await import('./stage3d');
          if (over) return;
          const made = await createLanternSky({
            host: at,
            screen,
            page: scroller,
            words: WORDS,
            narrow: () => scroller.clientWidth < 720,
            still,
          });
          if (over) made?.dispose();
          else sky = made;
        }),
      )
      .catch((error: unknown) => console.warn('[start] no lanterns tonight:', error));
    return () => {
      over = true;
      const gone = sky;
      // Giving the canvas back can take half a second: not while the page that comes next is drawn.
      if (at.isConnected) gone?.dispose();
      else void idle().then(() => gone?.dispose());
    };
  }, [page, still]);

  return <div ref={host} className="st-backdrop" data-slot="start-backdrop" aria-hidden="true" />;
}

export { LanternBackdrop };
