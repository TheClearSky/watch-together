import { useEffect, useState } from 'react';
import { formatClock } from '../player/time';
import type { FilmClock } from '../stage/useProgress';
import { Diamond, Kicker } from '../ui';

type CatchUp = {
  code: string;
  /** Who shows the film on screen; null without one. */
  sharer: string | null;
  /** Who has its remote, if that is not the sharer. */
  holder: string | null;
  here: number;
};

/** The slip's words once it is gone, for the band's small line. */
function catchUpKicker({ code, holder, here }: CatchUp): string[] {
  return [code, 'You’re in', `${here} here`, ...(holder ? [`${holder} has the remote`] : [])];
}

/** The same, said once to a screen reader. */
function catchUpSpoken({ sharer, holder, here }: CatchUp): string {
  return ['You’re in.', sharer ? `${sharer} is showing a film.` : 'Nothing is showing yet.', holder ? `${holder} has the remote.` : '', `${here} here.`].filter(Boolean).join(' ');
}

/** Just let in, perhaps in the middle of a film: what is going on, on a slip laid on the band. */
function CatchUpSlip({ facts, clock }: { facts: CatchUp; clock: FilmClock | null }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const at = facts.sharer ? clock?.() : null;
  const film = facts.sharer ? [at ? formatClock(at.time, at.duration) : null, `${facts.sharer} is showing`, facts.holder && `${facts.holder} has the remote`] : ['Nothing is showing yet'];
  return (
    <div className='wt-catchup' data-wt='catch-up' aria-hidden='true'>
      <div className='wt-paper wt-paper--slip wt-catchup-in'>
        <Kicker>You’re in</Kicker>
        {[film, [`${facts.here} here`, 'Earlier chat isn’t kept']].map((line, row) => (
          <p key={row}>
            {line.filter(Boolean).map((words, at) => (
              <span key={at}>
                {at > 0 && <Diamond />}
                {words}
              </span>
            ))}
          </p>
        ))}
      </div>
    </div>
  );
}

export { catchUpKicker, catchUpSpoken, CatchUpSlip };
export type { CatchUp };
