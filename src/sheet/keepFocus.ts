import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

/**
 * Keeps the keyboard in the sheet (or the page of a phone) when what had it is gone. After a dialog it
 * goes back to where it was. Where that is gone too (a card of somebody who
 * left, a button that was pressed), it goes to the sheet itself: not to another
 * button, which a key still held down would press.
 */
function useKeepFocus(inside: RefObject<HTMLElement | null>): void {
  const last = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const root = inside.current;
    const note = (event: FocusEvent) => {
      last.current = event.target as HTMLElement;
    };
    root?.addEventListener('focusin', note);
    return () => root?.removeEventListener('focusin', note);
  });
  useEffect(() => {
    const active = document.activeElement;
    if (active !== null && active !== document.body) return;
    const sheet = inside.current?.closest<HTMLElement>('[role="dialog"], .wt-leaf');
    (last.current?.isConnected ? last.current : sheet)?.focus({ preventScroll: true });
    if (document.activeElement === document.body) sheet?.focus({ preventScroll: true }); // it is there, but cannot be used now
  });
}

export { useKeepFocus };
