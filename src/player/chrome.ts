/**
 * When the player's chrome (the bar, and whatever the shell hangs on it) is
 * up. It hides by itself only while the film plays and nobody needs it.
 */

/** Untouched for this long while playing, and the chrome goes. */
const HIDE_AFTER_MS = 2500;

type ChromeState = {
  /** The mouse moved, a tap or a key asked for it, less than HIDE_AFTER_MS ago. */
  awake: boolean;
  playing: boolean;
  menuOpen: boolean;
  /** The shell holds it up (an open popover, a request, focus in its own band). */
  kept: boolean;
  /** The remote was just handed to me and I have not used it yet. */
  handed: boolean;
};

function chromeVisible({ awake, playing, menuOpen, kept, handed }: ChromeState): boolean {
  return awake || !playing || menuOpen || kept || handed;
}

/** What a single tap on the film does: it only ever shows or hides the chrome. */
function tapOnFilm({ visible, playing }: { visible: boolean; playing: boolean }): 'hide' | 'show' {
  return visible && playing ? 'hide' : 'show';
}

export { chromeVisible, HIDE_AFTER_MS, tapOnFilm };
export type { ChromeState };
