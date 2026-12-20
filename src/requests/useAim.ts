import { useRef } from 'react';
import type { PointerEvent, RefObject } from 'react';
import { aimAt } from './aim';
import type { Point } from './aim';

/** For the film's own box: keeps a mouse move from waking it while the mouse is on its way to a slip. */
function useAim(zone: RefObject<HTMLElement | null>, folded: boolean) {
  const from = useRef<Point | null>(null);
  return (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    const to = { x: event.clientX, y: event.clientY };
    const box = folded ? zone.current?.getBoundingClientRect() : undefined;
    if (!box || box.height === 0) {
      from.current = to;
      return;
    }
    const aim = aimAt(box, from.current ?? { x: to.x - event.movementX, y: to.y - event.movementY }, to);
    if (aim !== 'still') from.current = to;
    if (aim !== 'elsewhere') event.stopPropagation();
  };
}

export { useAim };
