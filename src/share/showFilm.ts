/**
 * Putting another film of mine in front of the room: instead of one that is
 * showing (the same people go on watching), or next to it.
 */
import type { FilmFailure, PickedFilm } from '../start/filmFirst';

type ShowPorts<Film extends PickedFilm> = {
  /** The share that lives in this tab already, if any. */
  shareIn(tabId: string): string | null;
  /** null when this browser can play it, else why not. */
  check(film: Film): Promise<FilmFailure | null>;
  /** Opens its tab; resolves to whether it is on screen. */
  open(film: Film): Promise<boolean>;
  /** The share goes on in another tab, with everybody who watches it. */
  retarget(shareId: string, tabId: string): void;
  /** Starts a share of its own for it. */
  show(film: Film): void;
};

type PutOnResult = { kind: 'replaced' | 'as-well' | 'already' } | { kind: 'failed'; why: FilmFailure };

/**
 * `instead`: the share that gives way, and its tab. The film is looked at
 * first, so that a file nobody could watch never takes the place of one they
 * are watching; and if it does not open after all, the old one stays shown.
 */
async function putOn<Film extends PickedFilm>(film: Film, instead: { shareId: string; tabId: string } | null, ports: ShowPorts<Film>): Promise<PutOnResult> {
  if (ports.shareIn(film.tabId) !== null) {
    await ports.open(film);
    return { kind: 'already' };
  }
  if (instead === null) {
    ports.show(film);
    return { kind: 'as-well' };
  }
  const unreadable = (error: unknown): FilmFailure => ({ kind: 'unreadable', message: error instanceof Error ? error.message : String(error) });
  const why = await ports.check(film).catch(unreadable);
  if (why) return { kind: 'failed', why };
  // Stopped, or gone elsewhere, while it was being read.
  if (ports.shareIn(instead.tabId) !== instead.shareId) return { kind: 'failed', why: { kind: 'not-shown' } };
  ports.retarget(instead.shareId, film.tabId);
  const failure = await ports.open(film).then((on): FilmFailure | null => (on ? null : { kind: 'not-shown' }), unreadable);
  if (failure) {
    ports.retarget(instead.shareId, instead.tabId);
    return { kind: 'failed', why: failure };
  }
  return { kind: 'replaced' };
}

export { putOn };
export type { PutOnResult, ShowPorts };
