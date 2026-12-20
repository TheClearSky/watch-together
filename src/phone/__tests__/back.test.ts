import { describe, expect, it } from 'vitest';
import { createBack, depthOf } from '../back';
import type { Entries } from '../back';

/** A browser's history, with its moves arriving a moment later as they do. */
function setup(before: unknown[] = [{ idx: 0 }]) {
  const list = [...before];
  let at = list.length - 1;
  const queue: (() => void)[] = [];
  const listeners = new Set<() => void>();
  let left = false;
  const go = (delta: number) =>
    queue.push(() => {
      if (at + delta < 0) {
        left = true;
        return;
      }
      at = Math.min(list.length - 1, at + delta);
      for (const listener of listeners) listener();
    });
  const entries: Entries = {
    state: () => list[at],
    push: (state) => {
      list.splice(at + 1);
      list.push(state);
      at += 1;
    },
    go,
    onMove: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const run = () => {
    while (queue.length > 0) queue.shift()!();
  };
  const back = createBack(entries, (job) => queue.push(job));
  run();
  const closed: string[] = [];
  const open = (name: string) => {
    const gone = back.add(() => {
      closed.push(name);
    });
    return gone;
  };
  return {
    closed,
    open,
    run,
    press: () => {
      go(-1);
      run();
    },
    forward: () => {
      go(1);
      run();
    },
    depth: () => depthOf(list[at]),
    entries: () => at + 1,
    left: () => left,
  };
}

describe('Back on a phone', () => {
  it('closes what is open, the last one first, and only then leaves', () => {
    const page = setup();
    page.open('room');
    page.run();
    page.open('card');
    page.run();
    expect(page.entries()).toBe(3);
    page.press();
    expect(page.closed).toEqual(['card']);
    page.press();
    expect(page.closed).toEqual(['card', 'room']);
    expect(page.left()).toBe(false);
    page.press();
    expect(page.left()).toBe(true);
  });

  it('what is closed on the page leaves no entry behind', () => {
    const page = setup();
    const gone = page.open('menu');
    page.run();
    gone();
    page.run();
    expect(page.depth()).toBe(0);
    expect(page.entries()).toBe(1);
    expect(page.closed).toEqual([]);
  });

  it('one page giving way to the next moves nothing', () => {
    const page = setup();
    const gone = page.open('room');
    page.run();
    gone();
    page.open('invite');
    page.run();
    expect(page.depth()).toBe(1);
    page.press();
    expect(page.closed).toEqual(['invite']);
  });

  it('something opened while the entry of the one before is still going gets its own', () => {
    const page = setup();
    const gone = page.open('menu');
    page.run();
    gone();
    // the entry is on its way out, and the next thing opens at once
    page.open('sheet');
    page.run();
    expect(page.depth()).toBe(1);
    page.press();
    expect(page.closed).toEqual(['sheet']);
  });

  it('keeps what others wrote into the entry', () => {
    const page = setup([{ idx: 4, key: 'a' }]);
    page.open('menu');
    page.run();
    expect(page.entries()).toBe(2);
    page.press();
    expect(page.closed).toEqual(['menu']);
  });

  it('entries left over from before a reload are gone back over', () => {
    const page = setup([{ idx: 0 }, { idx: 0, wtDepth: 1 }, { idx: 0, wtDepth: 2 }]);
    expect(page.depth()).toBe(0);
    expect(page.entries()).toBe(1);
  });

  it('Forward brings nothing back, and leaves nothing behind', () => {
    const page = setup();
    page.open('room');
    page.run();
    page.press();
    page.forward();
    expect(page.depth()).toBe(0);
    expect(page.closed).toEqual(['room']);
  });
});
