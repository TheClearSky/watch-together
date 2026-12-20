import type { ReactNode } from 'react';
import { Button, Kicker } from '../ui';
import { filmLabel } from '../start/filmLabel';
import type { MyFilm } from './OpenCard';

type RoomFilms = {
  mine: readonly (MyFilm & { tabId: string })[];
  others: readonly { shareId: string; title: string; sharerName: string; lost: boolean }[];
  nameOf(memberId: string): string;
  onWatch(shareId: string): void;
  onGoTo(tabId: string): void;
  onTakeBack(shareId: string): void;
  /** Asks first, where somebody would notice. */
  onStop(shareId: string): void;
};

/** What the room can watch: mine, with their controls, and the others'. */
function Showing({ mine, others, nameOf, onWatch, onGoTo, onTakeBack, onStop }: RoomFilms) {
  return (
    <section className='wt-card-sec' data-tour='showing'>
      <Kicker as='h3'>Showing in the room</Kicker>
      {mine.length + others.length === 0 && <p className='wt-card-p'>Nothing yet. Open a film and press “Show to the room” in its bar, and everyone can watch it with you.</p>}
      <ul className='wt-shown'>
        {mine.map(({ shareId, tabId, title, onStream, controller }) => (
          <li key={shareId}>
            <span className='wt-shown-t' title={title}>
              <b>{filmLabel(title).title}</b>
              <small>
                Shown by you · {onStream} on stream{controller ? ` · ${nameOf(controller)} has the remote` : ''}
              </small>
            </span>
            <span className='wt-shown-acts'>
              <Button variant='ink' size='sm' onClick={() => onGoTo(tabId)}>
                Go to it
              </Button>
              {controller && (
                <Button variant='line' size='sm' data-wt='take-back' onClick={() => onTakeBack(shareId)}>
                  Take the remote back
                </Button>
              )}
              <Button variant='act' danger data-wt='panel-share-stop' onClick={() => onStop(shareId)}>
                Stop showing…
              </Button>
            </span>
          </li>
        ))}
        {others.map(({ shareId, title, sharerName, lost }) => (
          <li key={shareId}>
            <span className='wt-shown-t' title={title}>
              <b>{filmLabel(title).title}</b>
              <small>
                Shown by {sharerName}
                {lost && ' · reconnecting'}
              </small>
            </span>
            <span className='wt-shown-acts'>
              <Button variant='ink' size='sm' data-wt='watch' onClick={() => onWatch(shareId)}>
                Watch
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What the room is watching, and my own films: the open ones and the folder. */
function FilmsTab({ room, library }: { room: RoomFilms | null; library: ReactNode }) {
  return (
    <div className='wt-card-page' data-wt='films-page'>
      {room && <Showing {...room} />}
      {library}
    </div>
  );
}

export { FilmsTab };
export type { RoomFilms };
