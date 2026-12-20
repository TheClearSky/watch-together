/** What is printed over the middle of the film. One thing at a time. */

type FilmState = {
  /** This player is the one on screen. */
  active: boolean;
  /** Someone else's live stream rather than a file. */
  stream: boolean;
  failed: boolean;
  /** The file is being examined, before there is anything to play. */
  opening: boolean;
  /** There is a source for the element. */
  hasSource: boolean;
  /** The element has read the film's metadata. */
  loaded: boolean;
  /** A seek or a stall: the picture is frozen until data arrives. */
  buffering: boolean;
  playing: boolean;
  /** The browser refused to start the stream without a tap. */
  needsTap: boolean;
  /** My buttons go to the sharer: the shared film starts over there. */
  remote: boolean;
};

type FilmStatus = { kind: 'loading' | 'waiting'; text: string } | { kind: 'start' } | null;

function filmStatus(state: FilmState): FilmStatus {
  if (state.failed) return null; // the error plate says it
  if (!state.stream && (state.opening || (state.hasSource && !state.loaded))) {
    return { kind: 'loading', text: state.opening ? 'Opening video…' : 'Loading video…' };
  }
  if (!state.active) return null;
  if (state.buffering) return state.loaded ? { kind: 'waiting', text: state.stream ? 'Buffering…' : 'Seeking…' } : null;
  const paused = !state.stream && state.hasSource && state.loaded && !state.playing && !state.remote;
  return state.needsTap || paused ? { kind: 'start' } : null;
}

export { filmStatus };
export type { FilmState, FilmStatus };
