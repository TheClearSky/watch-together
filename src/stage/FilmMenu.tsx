import type { RefObject } from 'react';
import { Menu, MenuItem, MenuSeparator, usePopover } from '../ui';

/** An open film: a file of mine, or someone's I am watching. */
type OpenFilm = { id: string; label: string; note?: string; active: boolean };

/** A film of mine that the room sees. */
type Showing = {
  /** What becomes of it when I pick another: that one takes its place, or is shown as well. */
  replace: boolean;
  onReplace(replace: boolean): void;
  onStop(): void;
};

/** What can be done from the title (and from the start page's "Open films"). */
type FilmActions = {
  films: readonly OpenFilm[];
  onShow(id: string): void;
  onClose(id: string): void;
  onPick(): void;
  /** The next film in the folder, when there is one. */
  next?: { name: string; run(): void };
  showing?: Showing;
  /** On a film of mine that only I see: show it to the room. */
  showToRoom?: () => void;
  /** On someone else's film: ask for the file. */
  saveCopy?: { disabled: boolean; run(): void };
  onLibrary(): void;
  /** Back to the start page; left out when it is already there. */
  onStart?: () => void;
};

type FilmMenuProps = FilmActions & {
  id: string;
  anchor: RefObject<HTMLElement | null>;
  side: 'top' | 'bottom';
  align: 'start' | 'end';
  container: HTMLElement | null;
};

/** The choice for the film I pick next. It stays open: the choice is read, then the film is picked. */
function ForThePick({ replace, onReplace }: Pick<Showing, 'replace' | 'onReplace'>) {
  const choose = (value: boolean) => () => {
    onReplace(value);
    return false;
  };
  return (
    <div role='group' aria-label='The film you pick'>
      <MenuSeparator />
      <MenuItem checked={replace} data-wt='replace-for-everyone' onSelect={choose(true)}>
        Replace for everyone
      </MenuItem>
      <MenuItem checked={!replace} data-wt='show-as-well' onSelect={choose(false)}>
        Show it as well
      </MenuItem>
      <p className='wt-film-menu-say' role='status'>
        {replace ? 'Whoever is watching goes on with the film you pick. This one keeps its place.' : 'Both films are on, and everyone picks which to watch.'}
      </p>
      <MenuSeparator />
    </div>
  );
}

/** The films that are open, what the room sees of them, and where to go from here. */
function FilmMenu({ id, anchor, side, align, container, films, onShow, onClose, onPick, next, showing, showToRoom, saveCopy, onLibrary, onStart }: FilmMenuProps) {
  const menu = usePopover(id);
  const on = films.find((film) => film.active);
  const others = films.some((film) => !film.active);
  return (
    <Menu id={id} open={menu.open} onClose={() => menu.setOpen(false)} anchor={anchor} label='Films' side={side} align={align} gap={10} container={container} className='wt-film-menu'>
      {others &&
        films.map((film) => (
          <MenuItem key={film.id} checked={film.active} data-wt='open-film' onSelect={() => onShow(film.id)}>
            <span className='wt-film-menu-name'>{film.label}</span>
            {film.note && <small className='wt-film-menu-note'>{film.note}</small>}
          </MenuItem>
        ))}
      {others && <MenuSeparator />}
      {showToRoom && (
        <MenuItem icon='projector' data-wt='menu-show' onSelect={showToRoom}>
          Show to the room
        </MenuItem>
      )}
      <MenuItem icon='file' data-wt='open-video' onSelect={onPick}>
        {films.length > 0 ? 'Pick another film…' : 'Pick a film…'}
      </MenuItem>
      {next && (
        <MenuItem icon='next' data-wt='next-film' onSelect={next.run}>
          <span className='wt-film-menu-name'>Next in folder: {next.name}</span>
        </MenuItem>
      )}
      {showing && <ForThePick {...showing} />}
      {saveCopy && (
        <MenuItem icon='download' disabled={saveCopy.disabled} onSelect={saveCopy.run}>
          Save a copy
        </MenuItem>
      )}
      <MenuItem icon='folder' onSelect={onLibrary}>
        Library and open films
      </MenuItem>
      {onStart && (
        <MenuItem icon='door' data-wt='welcome' onSelect={onStart}>
          Start page
        </MenuItem>
      )}
      {on && (
        <>
          <MenuSeparator />
          {showing && (
            <MenuItem danger icon='stop' data-wt='menu-stop' onSelect={showing.onStop}>
              Stop showing…
            </MenuItem>
          )}
          <MenuItem icon='close' data-wt='close-film' onSelect={() => onClose(on.id)}>
            Close this film{showing && '…'}
          </MenuItem>
        </>
      )}
    </Menu>
  );
}

export { FilmMenu };
export type { FilmActions, OpenFilm, Showing };
