import { useEffect } from 'react';
import { Button, Icon, Kicker, Title } from '../ui';
import type { IconName } from '../ui';
import { formatTime } from './time';

/** Words never sit on the film itself: each of these stands on a night plate. */

/** Working on it: a word and a rule that keeps moving. `detail` is for a film
 *  that is slow to open, in the browser's own numbers. */
function WaitingPlate({ text, detail }: { text: string; detail?: string | null }) {
  return (
    <div className='wt-film-wait'>
      <div className='wt-film-plate'>
        <span>{text}</span>
        <i className='wt-film-busy' aria-hidden='true' />
        {detail && <span className='wt-film-detail'>{detail}</span>}
      </div>
    </div>
  );
}

/** The big way to start a film that sits ready. `label` (a room waiting for
 *  its people) also dims the first frame. */
function PlayDisc({ label, onPlay }: { label?: string; onPlay(): void }) {
  return (
    <>
      {label && <div className='wt-film-dim' />}
      <div className='wt-film-start'>
        <button type='button' aria-label='Play video' className='wt-film-disc' onClick={onPlay}>
          <Icon name='play' size={24} />
        </button>
        {label && <span className='wt-film-plate'>{label}</span>}
      </div>
    </>
  );
}

/** Back at somebody's film that runs, and the browser wants a press before it gives it sound: the one thing to do. */
function RejoinCard({ sharer, onPlay }: { sharer: string; onPlay(): void }) {
  return (
    <div className='wt-film-rejoin'>
      <button type='button' data-wt='rejoin' className='wt-paper wt-paper--slip' onClick={onPlay}>
        <Kicker as='span'>{sharer} is showing</Kicker>
        <span className='wt-film-rejoin-t'>
          <Icon name='play' size={24} />
          <Title as='span' size='t5'>
            Tap to rejoin the film
          </Title>
        </span>
        <span className='wt-film-rejoin-n'>It goes on where they are. The browser wants a press before it plays sound.</span>
      </button>
    </div>
  );
}

function ErrorPlate({ text, onDismiss }: { text: string; onDismiss(): void }) {
  return (
    <div role='alert' className='wt-film-plate wt-film-error'>
      <span>{text}</span>
      <button type='button' className='wt-bar-btn' aria-label='Dismiss' onClick={onDismiss}>
        <Icon name='close' size={14} />
      </button>
    </div>
  );
}

function ResumedPlate({ at, onStartOver }: { at: number; onStartOver(): void }) {
  return (
    <div className='wt-film-plate wt-film-resumed'>
      <span>Resumed at {formatTime(at)}</span>
      <Button variant='act-dark' className='wt-film-act' onClick={onStartOver}>
        Start over
      </Button>
    </div>
  );
}

function FullscreenOffer({ onAccept }: { onAccept(): void }) {
  return (
    <Button variant='dark' icon='full' className='wt-film-offer' onClick={onAccept}>
      Tap for fullscreen
    </Button>
  );
}

const RIPPLE_MS = 600;
type RippleSide = 'left' | 'right' | 'center';

/** The answer to a double-tap. Goes by itself (by the clock: with reduced
 *  motion there is no animation to wait for). */
function Ripple({ side, playing, onDone }: { side: RippleSide; playing: boolean; onDone(): void }) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, RIPPLE_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one timer per ripple
  }, []);
  const icon: IconName = side === 'left' ? 'back10' : side === 'right' ? 'fwd10' : playing ? 'play' : 'pause';
  return (
    <div className={`wt-film-ripple wt-film-ripple--${side}`} aria-hidden='true'>
      <Icon name={icon} size={24} />
    </div>
  );
}

export { ErrorPlate, FullscreenOffer, PlayDisc, RejoinCard, ResumedPlate, Ripple, WaitingPlate };
export type { RippleSide };
