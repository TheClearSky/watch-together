import { useEffect, useRef } from 'react';

/**
 * A phone's Back closes what lies open before it leaves the page: somebody's
 * card, a menu, a page or a sheet, the last one opened first.
 *
 * For each open layer the browser's history has one more entry at the same
 * address, numbered in its state. Back takes one entry away and its layer
 * closes; a layer closed on the page takes its entry away itself. So the
 * history never holds more than what is open.
 */

/** The part of `window.history` and its events this needs. */
type Entries = {
  /** The state of the entry on show. */
  state(): unknown;
  push(state: object): void;
  go(delta: number): void;
  /** Back or forward was pressed, or `go` has arrived. */
  onMove(listener: () => void): () => void;
};

const depthOf = (state: unknown): number => {
  const depth = (state as { wtDepth?: unknown } | null)?.wtDepth;
  return typeof depth === 'number' ? depth : 0;
};

function createBack(entries: Entries, later: (run: () => void) => void) {
  const open: (() => void)[] = [];
  /** A `go` of our own is under way: the move it ends in is nobody's Back. */
  let moving = false;
  let due = false;

  const match = () => {
    due = false;
    if (moving) return;
    const have = depthOf(entries.state());
    for (let depth = have + 1; depth <= open.length; depth += 1) entries.push({ ...(entries.state() as object | null), wtDepth: depth });
    if (have > open.length) {
      moving = true;
      entries.go(open.length - have);
    }
  };
  // One layer often gives way to the next: look once they are done.
  const soon = () => {
    if (due) return;
    due = true;
    later(match);
  };
  const stop = entries.onMove(() => {
    if (moving) moving = false;
    else for (let count = open.length - depthOf(entries.state()); count > 0; count -= 1) open.pop()?.();
    soon();
  });
  soon();

  return {
    /** Something lies open; `close` puts it away. The function it returns says that it is gone. */
    add(close: () => void): () => void {
      open.push(close);
      soon();
      return () => {
        const at = open.indexOf(close);
        if (at < 0) return; // Back closed it
        open.splice(at, 1);
        soon();
      };
    },
    stop,
  };
}

const browserEntries: Entries = {
  state: () => window.history.state,
  push: (state) => window.history.pushState(state, ''),
  go: (delta) => window.history.go(delta),
  onMove: (listener) => {
    window.addEventListener('popstate', listener);
    return () => window.removeEventListener('popstate', listener);
  },
};

let back: ReturnType<typeof createBack> | null = null;

/** While `open`, Back calls `close` instead of leaving. Only where a finger is the way to point: there Back is a
 *  gesture made without looking; elsewhere it is a button that means the page before. */
function useBackCloses(open: boolean, close: () => void): void {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!window.matchMedia('(pointer: coarse)').matches) return undefined;
    // (At once, open or not: a reload may have left entries of things that are not open any more.)
    back ??= createBack(browserEntries, (run) => void window.setTimeout(run, 0));
    return open ? back.add(() => latest.current()) : undefined;
  }, [open]);
}

/** Answers an open question as Esc does. (On Android the browser does this itself; a swipe on an iPhone does not.) */
function cancelDialog(): void {
  document.querySelector('dialog[open]')?.dispatchEvent(new Event('cancel', { cancelable: true }));
}

export { cancelDialog, createBack, depthOf, useBackCloses };
export type { Entries };
