import { useEffect, useRef, useState } from 'react';
import { useMediaQuery } from '../app/useMediaQuery';

/**
 * A phone's keyboard, seen from the page. Most browsers lay it over the page
 * and only shrink what can be seen of it (the visual viewport); some shrink the
 * page itself. Either way there is a field with the focus and far less height
 * than before.
 *
 *   up    there is room for the film and a few messages over it
 *   low   there is not (a phone on its side): the chat takes what is left
 */
type Keyboard = 'down' | 'up' | 'low';

type KeyboardFacts = {
  typing: boolean;
  /** Seen now, and the most that was seen at this width. Unzoomed px. */
  height: number;
  tallest: number;
};

/** No browser bar that comes and goes takes this much. */
const TAKEN = 0.25;
const LOW_PX = 340;

function keyboardOf({ typing, height, tallest }: KeyboardFacts): Keyboard {
  if (!typing || height > tallest * (1 - TAKEN)) return 'down';
  return height < LOW_PX ? 'low' : 'up';
}

const typingIn = (scope: string) => document.activeElement?.matches('input, textarea') === true && document.activeElement.closest(scope) !== null;

/**
 * Follows the keyboard while a field inside `scope` has the focus. Meanwhile the
 * part of the page that can be seen is kept in two variables on the root:
 * `--wt-seen-y` (its top) and `--wt-seen-h` (its height).
 */
function useKeyboard(scope: string): { typing: boolean; keyboard: Keyboard } {
  const finger = useMediaQuery('(pointer: coarse)');
  const [state, setState] = useState<{ typing: boolean; keyboard: Keyboard }>({ typing: false, keyboard: 'down' });
  const most = useRef({ width: 0, height: 0 });

  useEffect(() => {
    const seen = window.visualViewport;
    if (!finger || !seen) return undefined;
    const root = document.documentElement.style;
    const read = () => {
      const height = seen.height * seen.scale;
      const width = Math.round(seen.width * seen.scale);
      if (most.current.width !== width) most.current = { width, height: Math.max(height, window.innerHeight) };
      most.current.height = Math.max(most.current.height, height);
      const typing = typingIn(scope);
      const keyboard = keyboardOf({ typing, height, tallest: most.current.height });
      if (keyboard !== 'down') {
        root.setProperty('--wt-seen-y', `${seen.pageTop}px`);
        root.setProperty('--wt-seen-h', `${seen.height}px`);
      }
      setState((was) => (was.typing === typing && was.keyboard === keyboard ? was : { typing, keyboard }));
    };
    // Focus moves from one element to the next in two steps: look after both.
    const soon = () => queueMicrotask(read);
    read();
    seen.addEventListener('resize', read);
    seen.addEventListener('scroll', read);
    document.addEventListener('focusin', read);
    document.addEventListener('focusout', soon);
    return () => {
      seen.removeEventListener('resize', read);
      seen.removeEventListener('scroll', read);
      document.removeEventListener('focusin', read);
      document.removeEventListener('focusout', soon);
      setState({ typing: false, keyboard: 'down' });
    };
  }, [finger, scope]);

  return state;
}

/** A media query that holds still while somebody types: a keyboard that shrinks
 *  the page must not take the field away from under it. Turning the phone does. */
function useSteadyQuery(query: string, typing: boolean): boolean {
  const now = useMediaQuery(query);
  const held = useRef<{ width: number; matches: boolean } | null>(null);
  if (!typing) held.current = null;
  else if (held.current?.width !== window.innerWidth) held.current = { width: window.innerWidth, matches: now };
  return held.current?.matches ?? now;
}

export { keyboardOf, useKeyboard, useSteadyQuery };
export type { Keyboard };
