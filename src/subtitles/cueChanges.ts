import type { Cue } from '../media/subtitleText';

type ShownCue = { startTime: number; endTime: number; text: string };

const keyOf = (start: number, end: number, text: string) => `${start.toFixed(3)} ${end.toFixed(3)} ${text}`;

/**
 * What to change in a track on show so that it has these cues, `shift`
 * seconds earlier (an element's clock can run apart from the film's). Those
 * over before the element's 0 are left out.
 *  - `gone`: indexes in `here` to take away
 *  - `fresh`: cues to add, in the element's time
 */
function cueChanges(here: readonly ShownCue[], cues: readonly Cue[], shift: number): { gone: number[]; fresh: Cue[] } {
  const wanted = new Map<string, Cue[]>();
  for (const cue of cues) {
    const start = Math.max(0, cue.start - shift);
    const end = cue.end - shift;
    if (end <= 0) continue;
    const key = keyOf(start, end, cue.text);
    const same = wanted.get(key);
    const moved = { start, end, text: cue.text };
    if (same) same.push(moved);
    else wanted.set(key, [moved]);
  }
  const gone: number[] = [];
  here.forEach((cue, index) => {
    if (!wanted.get(keyOf(cue.startTime, cue.endTime, cue.text))?.pop()) gone.push(index);
  });
  return { gone, fresh: [...wanted.values()].flat() };
}

export { cueChanges };
