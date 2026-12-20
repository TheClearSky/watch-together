import type { RefObject } from 'react';
import { Menu, MenuItem, MenuSeparator, usePopover } from '../ui';

/** An open film: a file of mine, or someone's I am watching. */
type OpenFilm = { id: string; label: string; note?: string; active: boolean };

/** What can be done from the title (and from the start page's "Open films"). */
type FilmActions = {
  films: readonly OpenFilm[];
  onShow(id: string): void;
  onClose(id: string): void;
  onPick(): void;
  /** The next film in the folder, when there is one. */
  next?: { name: string; run(): void };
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

/** The films that are open, and where to go from here. */
function FilmMenu({ id, anchor, side, align, container, films, onShow, onClose, onPick, next, saveCopy, onLibrary, onStart }: FilmMenuProps) {
  const menu = usePopover(id);
  const on = films.find((film) => film.active);
  return (
    <Menu id={id} open={menu.open} onClose={() => menu.setOpen(false)} anchor={anchor} label='Films' side={side} align={align} gap={10} container={container} className='wt-film-menu'>
      {films.map((film) => (
        <MenuItem key={film.id} checked={film.active} data-wt='open-film' onSelect={() => onShow(film.id)}>
          <span className='wt-film-menu-name'>{film.label}</span>
          {film.note && <small className='wt-film-menu-note'>{film.note}</small>}
        </MenuItem>
      ))}
      {films.length > 0 && <MenuSeparator />}
      <MenuItem icon='file' data-wt='open-video' onSelect={onPick}>
        {films.length > 0 ? 'Pick another film…' : 'Pick a film…'}
      </MenuItem>
      {next && (
        <MenuItem icon='next' onSelect={next.run}>
          <span className='wt-film-menu-name'>Next in folder: {next.name}</span>
        </MenuItem>
      )}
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
          <MenuItem icon='close' data-wt='close-film' onSelect={() => onClose(on.id)}>
            Close this film
          </MenuItem>
        </>
      )}
    </Menu>
  );
}

export { FilmMenu };
export type { FilmActions, OpenFilm };
