import type { ReactNode } from 'react';
import { Button, Icon, Kicker } from '../ui';
import { filmLabel } from '../start/filmLabel';
import type { RecentFilm } from '../start/RecentFilms';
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

type Recent = {
  films: readonly RecentFilm[];
  onOpen(id: string): void;
};

/** The last few films, for opening one again. */
function Recently({ films, onOpen }: Recent) {
  return (
    <section className='wt-card-sec wt-card-hair'>
      <Kicker as='h3'>Recently watched</Kicker>
      <ul className='wt-lessons'>
        {films.slice(0, 3).map(({ id, name, detail }) => (
          <li key={id}>
            <button type='button' data-wt='recent-row' title={name} onClick={() => onOpen(id)}>
              <Icon name='clock' size={20} />
              <b>{filmLabel(name).title}</b>
              {detail && <small>{detail}</small>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

type FilmsTabProps = {
  room: RoomFilms | null;
  /** The films that are open, or null while none is. */
  open: ReactNode;
  recent: Recent;
  library: ReactNode;
};

/** What the room is watching, and my own films: the open ones, the last ones, and all there are. */
function FilmsTab({ room, open, recent, library }: FilmsTabProps) {
  return (
    <div className='wt-card-page' data-wt='films-page'>
      {room && <Showing {...room} />}
      {open && (
        <section className='wt-card-sec wt-card-hair'>
          <Kicker as='h3'>Open films</Kicker>
          <div className='wt-opened efm-paper'>{open}</div>
        </section>
      )}
      {recent.films.length > 0 && <Recently {...recent} />}
      <section className='wt-card-sec wt-card-rule'>{library}</section>
    </div>
  );
}

export { FilmsTab };
export type { RoomFilms };
