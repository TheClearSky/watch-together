import type { ReactNode } from 'react';
import { filmLabel } from '../start/filmLabel';
import { formatClock, formatTime } from '../player/time';
import { Kicker, Paper, Rules, Title } from '../ui';

type PositionCardProps = {
  kicker: string;
  /** The film, by its file name. */
  film: string;
  children?: ReactNode;
};

/** The film on a paper card, where its picture would be. */
function PositionCard({ kicker, film, children }: PositionCardProps) {
  return (
    <Paper className='wt-poscard' data-wt='position-card'>
      <Rules x={18} y={12} />
      <Kicker>{kicker}</Kicker>
      <Title key={film} as='h2' size='t6' print className='wt-poscard-t' title={film}>
        {filmLabel(film).title}
      </Title>
      {children}
    </Paper>
  );
}

type PositionProps = { label: string; time: number; duration: number | null; state?: string };

/** Where the film is, by the clock of whoever shows it. */
function Position({ label, time, duration, state }: PositionProps) {
  return (
    <p className='wt-poscard-pos'>
      <Kicker as='span'>{label}</Kicker>
      <b data-wt='their-position'>{formatClock(time, duration ?? Number.NaN)}</b>
      {duration !== null && <span className='wt-poscard-of'>of {formatTime(duration)}</span>}
      {state && (
        <Kicker as='span' data-wt='their-state'>
          {state}
        </Kicker>
      )}
    </p>
  );
}

export { Position, PositionCard };
