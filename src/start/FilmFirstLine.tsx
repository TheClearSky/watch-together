import { Button } from '../ui';
import { filmLabel } from './filmLabel';
import type { FilmFirstState } from './filmFirst';

/** What a film on its way can still be told. */
type FilmWay = 'cancel' | 'alone' | 'anyway' | 'another' | 'retry';

const WAY_WORDS: Record<FilmWay, string> = {
  cancel: 'Cancel',
  alone: 'Watch just for me',
  anyway: 'Open it anyway',
  another: 'Pick another film…',
  retry: 'Try again',
};

type FilmWords = { tone: 'status' | 'alert'; text: string; ways: FilmWay[] };

/** Where the picked film has got to, in words, and the ways on from there. Null when there is nothing to say. */
function filmWords(state: FilmFirstState): FilmWords | null {
  if (state.step === 'idle' || state.step === 'shown') return null;
  const { title } = filmLabel(state.film.name);
  switch (state.step) {
    case 'checking':
      return state.slow ? { tone: 'status', text: `Still opening ${title}. A slow or distant disk can take a while.`, ways: ['cancel'] } : { tone: 'status', text: `Opening ${title}…`, ways: [] };
    case 'opening':
      return state.slow ? { tone: 'status', text: 'The room is taking longer than usual.', ways: ['alone', 'cancel'] } : { tone: 'status', text: 'Opening the room…', ways: [] };
    case 'sharing':
      return { tone: 'status', text: `Putting ${title} on…`, ways: [] };
    case 'failed': {
      const { why } = state;
      const after = state.origin === 'start' ? ' No room was made.' : '';
      switch (why.kind) {
        case 'unplayable':
          return {
            tone: 'alert',
            text: why.soundOnly
              ? `This browser can play only the sound of this file: ${state.film.name}.${after}`
              : `This browser cannot play this file: ${state.film.name}. Its video or audio codec is not supported.${after}`,
            ways: ['another', 'anyway'],
          };
        case 'unreadable':
          return { tone: 'alert', text: `Couldn’t read ${state.film.name}${why.message ? `: ${why.message}` : '.'}`, ways: ['retry', 'another'] };
        case 'room':
          return { tone: 'alert', text: `Couldn’t open the room: ${why.message}. ${title} is still here.`, ways: ['retry', 'alone'] };
        case 'not-allowed':
          return { tone: 'alert', text: 'The room’s owner has not let you show films here.', ways: [] };
        case 'not-shown':
          return { tone: 'alert', text: `The room is open, but ${title} did not come on.`, ways: ['retry'] };
      }
    }
  }
}

function FilmFirstLine({ words, onWay }: { words: FilmWords; onWay(way: FilmWay): void }) {
  return (
    <div className="st-film" role={words.tone} data-wt="film-first" data-tone={words.tone}>
      {words.tone === 'status' && <i className="st-busy" aria-hidden="true" />}
      <span>{words.text}</span>
      {words.ways.map((way) => (
        <Button key={way} variant="act-dark" data-wt={`film-${way}`} onClick={() => onWay(way)}>
          {WAY_WORDS[way]}
        </Button>
      ))}
    </div>
  );
}

export { FilmFirstLine, filmWords, WAY_WORDS };
export type { FilmWay, FilmWords };
