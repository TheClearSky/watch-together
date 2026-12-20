/**
 * When the band under the film is folded into its strip. It goes with the
 * player's own controls: they hide while the film plays and nobody touches
 * anything, and come back on a pause, a mouse move, a tap or a key. The band
 * folds and unfolds with them, unless something of its own needs it.
 *
 * Somebody at the door does not unfold it (the request shows over the strip),
 * and neither does an open chat: you read along while the film runs.
 * Reduced motion changes how it folds (at once), never whether.
 */

/** The mouse moved over the band: it stays this long after the last move. */
const BAND_AWAKE_MS = 2500;
/** "Unfold" was pressed: long enough to read it and reach for something. */
const UNFOLD_MS = 6000;

type FoldInput = {
  /** A player is on screen (without one the band never folds). */
  film: boolean;
  /** The player's controls are up. */
  chrome: boolean;
  /** The band was touched or unfolded a moment ago. */
  awake: boolean;
  /** The keyboard is in the band or the strip. */
  focused: boolean;
  /** What is open over the film. */
  popover: 'none' | 'chat' | 'other';
  /** The strip has a CHAT tab for the chat to point at (not where it has no room for one). */
  chatOnStrip: boolean;
  /** A tutorial is pointing at things. */
  tour: boolean;
};

/** Does the band itself need to stay? The player keeps its controls up too. */
function holdsBand({ awake, focused, popover, chatOnStrip, tour }: FoldInput): boolean {
  return awake || focused || tour || popover === 'other' || (popover === 'chat' && !chatOnStrip);
}

function isFolded(input: FoldInput): boolean {
  return input.film && !input.chrome && !holdsBand(input);
}

export { BAND_AWAKE_MS, holdsBand, isFolded, UNFOLD_MS };
export type { FoldInput };
