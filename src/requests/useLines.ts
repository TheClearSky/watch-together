import { useCallback, useEffect, useRef, useState } from 'react';
import type { Line } from './line';

/** News stays this long over a playing film, longer while it is read or reached for. */
const A_WHILE_MS = 15_000;
/** The spoken line is taken away again, so the same words can be said twice. */
const SPOKEN_MS = 5_000;

type LineDesk = {
  lines: readonly Line[];
  /** Had their while: not over a playing film any more. */
  quiet: ReadonlySet<string>;
  /** Being read, or reached for with the mouse or the keyboard. */
  hold(id: string, held: boolean): void;
  /** For screen readers: what has just come. */
  spoken: string;
};

const passes = (line: Line) => line.folded === 'a-while' || line.forget !== undefined;

/** My lines, each with its own time on the stage, wherever it is printed. */
function useLines(lines: readonly Line[]): LineDesk {
  const [quiet, setQuiet] = useState<ReadonlySet<string>>(new Set());
  const [spoken, setSpoken] = useState('');
  const latest = useRef(lines);
  latest.current = lines;
  const known = useRef(new Set<string>());
  const timers = useRef(new Map<string, number>());

  const start = useCallback((id: string) => {
    window.clearTimeout(timers.current.get(id));
    timers.current.set(
      id,
      window.setTimeout(() => {
        timers.current.delete(id);
        setQuiet((now) => new Set(now).add(id));
        latest.current.find((line) => line.id === id)?.forget?.();
      }, A_WHILE_MS),
    );
  }, []);

  const key = lines.map((line) => line.id).join(' ');
  useEffect(() => {
    const now = latest.current;
    const ids = new Set(now.map((line) => line.id));
    const come = now.filter((line) => !known.current.has(line.id));
    known.current = ids;
    for (const line of come) if (passes(line)) start(line.id);
    for (const [id, timer] of timers.current) {
      if (ids.has(id)) continue;
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
    setQuiet((before) => ([...before].every((id) => ids.has(id)) ? before : new Set([...before].filter((id) => ids.has(id)))));
    const words = come.flatMap((line) => line.spoken ?? []);
    if (words.length > 0) setSpoken(words.join(' '));
  }, [key, start]);

  useEffect(() => {
    if (!spoken) return;
    const timer = window.setTimeout(() => setSpoken(''), SPOKEN_MS);
    return () => window.clearTimeout(timer);
  }, [spoken]);

  useEffect(() => {
    const running = timers.current;
    return () => {
      for (const timer of running.values()) window.clearTimeout(timer);
      running.clear();
      known.current = new Set();
    };
  }, []);

  const hold = useCallback(
    (id: string, held: boolean) => {
      const line = latest.current.find((other) => other.id === id);
      if (!line || !passes(line)) return;
      if (!held) return start(id);
      window.clearTimeout(timers.current.get(id));
      timers.current.delete(id);
    },
    [start],
  );

  return { lines, quiet, hold, spoken };
}

export { A_WHILE_MS, useLines };
export type { LineDesk };
