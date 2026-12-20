import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { formatTime } from '../player/time';
import { formatSize } from '../transfer/size';
import { Button } from '../ui';
import { useFocusHandedOn } from './NightSlip';
import type { StreamWait } from './watchWords';

type WaitingBlockProps = {
  wait: StreamWait;
  seconds: number;
  /** The same film on this device. */
  found: { file: File; inLibrary: boolean } | null;
  /** Reading a file of mine to compare it. */
  checking: boolean;
  onPlayMine(): void;
  /** A hand is worth lending: it has not come for a while. */
  onAgain: (() => void) | null;
  /** What came of a file of mine: it stands in for what happens by itself, so that a small screen shows it at once. */
  news?: ReactNode;
  /** That something else is on now. */
  children?: ReactNode;
};

/** Under the card, while there is no picture: what is going on, what comes next, and the way out. */
function WaitingBlock({ wait, seconds, found, checking, onPlayMine, onAgain, news, children }: WaitingBlockProps) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusHandedOn(ref);
  // "Keep waiting" puts the offers away; my own copy stays in the line of sources.
  const [waiting, setWaiting] = useState(false);
  const quiet = waiting && wait.trying;
  return (
    <div ref={ref} className='wt-waiting' data-wt='waiting' data-kind={wait.kind}>
      <p className='wt-waiting-line'>
        <span role='status'>{wait.line}</span>
        {wait.trying && (
          <span aria-hidden='true'>
            {' · '}
            <span data-wt='waiting-time'>{formatTime(seconds)}</span>
          </span>
        )}
        {wait.note && <span className='wt-waiting-note'> · {wait.note}</span>}
      </p>
      {wait.trying && <i className='wt-busy-rule' data-wt='trying' aria-hidden='true' />}
      {found && !quiet ? (
        <p className='wt-waiting-next' data-wt='copy-found'>
          {found.inLibrary ? 'Found in your library: ' : 'You have this film open: '}
          <b>
            {found.file.name} · {formatSize(found.file.size)}
          </b>
        </p>
      ) : (
        !news && <p className='wt-waiting-next'>{wait.next}</p>
      )}
      {news}
      <div className='wt-waiting-acts'>
        {!quiet && (
          <Button variant='gold' data-wt={found ? 'use-copy' : 'pick-copy'} aria-disabled={checking || undefined} onClick={onPlayMine}>
            {found ? 'Play my own copy' : 'Pick my copy…'}
          </Button>
        )}
        {!quiet && wait.trying && (
          <Button variant='dark' data-wt='keep-waiting' onClick={() => setWaiting(true)}>
            Keep waiting
          </Button>
        )}
        {onAgain && (
          <Button variant='act-dark' icon='retry' data-wt='try-again' className='wt-waiting-act' onClick={onAgain}>
            Try again
          </Button>
        )}
      </div>
      {children}
    </div>
  );
}

export { WaitingBlock };
