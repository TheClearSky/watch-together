import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { messagesOf } from './model';
import type { ChatLine } from './model';

/** This close to the end still counts as being there. */
const NEAR_PX = 24;

function atEnd({ scrollTop, clientHeight, scrollHeight }: Pick<HTMLElement, 'scrollTop' | 'clientHeight' | 'scrollHeight'>): boolean {
  return scrollHeight - clientHeight - scrollTop <= NEAR_PX;
}

/** What came after the line with this id; nothing when it is not there (any more). */
function after(lines: readonly ChatLine[], id: string | undefined): readonly ChatLine[] {
  const index = lines.findIndex((line) => line.id === id);
  return index < 0 ? [] : lines.slice(index + 1);
}

/**
 * The list stays at its end as long as the reader is there, also when it gets
 * smaller or larger. Scrolled up it stays put, and says how many messages came
 * meanwhile; only what I write myself goes to the end.
 */
function useFollow(lines: readonly ChatLine[]) {
  const list = useRef<HTMLDivElement | null>(null);
  const following = useRef(true);
  const last = useRef(lines.at(-1)?.id);
  const [below, setBelow] = useState(0);

  const toEnd = useCallback(() => {
    following.current = true;
    setBelow(0);
    const element = list.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, []);

  useLayoutEffect(() => {
    const came = messagesOf(after(lines, last.current));
    last.current = lines.at(-1)?.id;
    if (following.current || came.some((line) => line.mine)) toEnd();
    else if (came.length > 0) setBelow((count) => count + came.length);
  }, [lines, toEnd]);

  const ref = useCallback(
    (element: HTMLDivElement | null) => {
      list.current = element;
      if (!element) return undefined;
      const observer = new ResizeObserver(() => {
        if (following.current) element.scrollTop = element.scrollHeight;
      });
      observer.observe(element);
      return () => {
        observer.disconnect();
        list.current = null;
      };
    },
    [],
  );

  const onScroll = () => {
    if (!list.current) return;
    following.current = atEnd(list.current);
    if (following.current) setBelow(0);
  };

  return { ref, onScroll, below, toEnd };
}

export { after, atEnd, useFollow };
