import { Button, Kicker, Paper } from '../ui';
import { filmLabel } from './filmLabel';

type RecentFilm = { id: string; name: string; detail: string };

type RecentFilmsProps = {
  films: readonly RecentFilm[];
  onOpen(id: string): void;
  /** Only where the browser can link folders. */
  onLinkFolder?: () => void;
};

/** The films watched last, newest first; before there are any, the way to a whole folder of them. */
function RecentFilms({ films, onOpen, onLinkFolder }: RecentFilmsProps) {
  if (films.length === 0) {
    if (!onLinkFolder) return null;
    return (
      <p className="st-nofilms">
        No films yet ·{' '}
        <Button variant="act-dark" data-tour="link-folder" data-wt="link-folder" onClick={onLinkFolder}>
          Link a folder…
        </Button>
      </p>
    );
  }
  return (
    <section className="st-recent" aria-labelledby="start-recent">
      <Kicker as="h2" id="start-recent">
        <span className="st-wide">Recently watched · Click to show it tonight</span>
        <span className="st-narrow">Recent · Tap to show it tonight</span>
      </Kicker>
      <ul className="st-cards">
        {films.slice(0, 6).map((film) => {
          const { title, format } = filmLabel(film.name);
          return (
            <li key={film.id}>
              <button type="button" className="st-mini" data-wt="recent-film" title={film.name} onClick={() => onOpen(film.id)}>
                <Paper as="span" body="slip" className="st-mini-p">
                  <span className="st-plate" aria-hidden="true">
                    {format}
                  </span>
                  <span className="st-mini-w">
                    {film.detail && <span className="wt-kicker st-mini-k">{film.detail}</span>}
                    <span className="st-mini-t">{title}</span>
                  </span>
                </Paper>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export { RecentFilms };
export type { RecentFilm };
