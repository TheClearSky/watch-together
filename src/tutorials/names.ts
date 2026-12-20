import { any, inRoom, printsWords, shown } from './dom';

/**
 * Buttons, and a few whole sentences, that are different from one screen to the next. A script
 * writes `{people}`, and the words on screen are put in when they are said, so
 * Pop always names a button as it is printed in front of the visitor.
 */
type Name = {
  readonly words: readonly string[];
  readonly now: () => number;
  /** For a name with somebody's own in it: the button it is read from. */
  readonly read?: () => HTMLElement | null;
};

const phone = () => any('phonePages') !== null;
/** Worked with a finger. */
const touch = () => (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 1 : 0);

const NAMES: Readonly<Record<string, Name>> = {
  people: { words: ['**PEOPLE**', '**ROOM**'], now: () => (phone() ? 1 : 0) },
  library: { words: ['**LIBRARY**', '**MORE**'], now: () => (phone() && inRoom() ? 1 : 0) },
  help: { words: ['**?**', '**HELP**', '**MORE**'], now: () => (!phone() ? 0 : inRoom() ? 2 : 1) },
  /** The way to a film from a room that has none on. */
  roomPick: { words: ['**Pick a film to show the room**', '**Open a film of your own…**'], now: () => (shown('showFilm') || !shown('ownFilm') ? 0 : 1) },
  /** The way to a room from a film of my own: it says so when I am knocking somewhere. */
  makeRoom: {
    words: ['**MAKE IT A ROOM**', '**START A ROOM**', '**BACK TO THE DOOR**'],
    now: () => Math.max(0, ['make it', 'start', 'back'].findIndex((start) => shown('makeRoom')?.textContent?.trim().toLowerCase().startsWith(start))),
  },
  /** A slip on a phone has no room for the third answer: it is on the room's own page. */
  decline: {
    words: ['**Decline** says no.', 'To say no, press {people}: **Decline** is there.'],
    now: () => (phone() && !any('roomPanel') ? 1 : 0),
  },
  /** In the player's bar, where a small screen has room for a mark only. */
  share: { words: ['**Show to the room**', 'the button with the projector'], now: () => (printsWords(shown('share')) ? 0 : 1) },
  stop: { words: ['**STOP SHOWING…**', 'The square'], now: () => (printsWords(shown('stopShare')) ? 0 : 1) },
  volume: {
    words: ['This is your volume, and it is *yours only*: nobody else hears a difference.', 'Your volume is in the settings, behind this button. It is *yours only*: nobody else hears a difference.'],
    now: () => (shown('volume') || !shown('settings') ? 0 : 1),
  },
  play: {
    words: ['This plays the film and stops it, and so does [[Space]].', 'This plays the film and stops it, and so do two quick taps in the middle of the film.'],
    now: touch,
  },
  wakeUp: { words: ['Move the mouse, and it is back.', 'Touch the film, and it is back.'], now: touch },
  fullscreen: {
    words: ['This fills the screen with the film, and so does a double click on the film itself.', 'This fills the screen with the film. With **Fullscreen when rotated** in the settings, turning the phone does it too.'],
    now: touch,
  },
  drop: { words: ['You can also drop a film on the page.', 'Nothing is uploaded.'], now: touch },
  ask: { words: ['**Ask … for the remote**', 'the button with the hand'], now: () => (printsWords(shown('askRemote')) ? 0 : 1), read: () => shown('askRemote') },
};

const TOKEN = /\{([a-zA-Z]+)\}/g;

/** The text with every button called as it is on screen now. */
function withNames(text: string): string {
  return text.replace(TOKEN, (whole, key: string) => {
    const name = NAMES[key];
    if (!name) return whole;
    const words = name.words[name.now()] ?? name.words[0];
    const printed = words.includes('…') ? name.read?.()?.textContent?.trim() : undefined;
    return printed && !/[*`]/.test(printed) ? `**${printed}**` : withNames(words);
  });
}

export { NAMES, withNames };
