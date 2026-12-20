import { useEffect, useRef, useState } from 'react';
import { progressFill } from '../ui';

/** Where the film on screen is, when asked; null when nobody knows yet. */
type FilmClock = () => { time: number; duration: number } | null;

/** How far the film is, 0 to 1, read twice a second by whoever prints it
 *  (the app around it does not re-render for a moving clock). */
function useProgress(clock: FilmClock | null): number {
  const latest = useRef(clock);
  latest.current = clock;
  const [fill, setFill] = useState(0);
  useEffect(() => {
    const read = () => {
      const now = latest.current?.();
      setFill(now ? Math.round(progressFill(now.time, now.duration) * 1000) / 1000 : 0);
    };
    read();
    const timer = window.setInterval(read, 500);
    return () => window.clearInterval(timer);
  }, []);
  return fill;
}

export { useProgress };
export type { FilmClock };
