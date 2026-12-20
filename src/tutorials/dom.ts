/**
 * How the tutorials find things in the app WITHOUT the app marking them:
 * accessible names, roles, the hooks the app's own checks use (`data-wt`),
 * the folder library's `data-efm` hooks, and visible text. Every selector lives in `SELECTORS` so a unit
 * test can check them all, and the real-Chrome check runs each one through
 * the browser's own parser.
 *
 * Everything here must be cheap (it runs every frame / tick while a step
 * shows) and must never throw — a broken lookup means "not on screen".
 */

const SELECTORS = {
  stage: '[data-band]',
  /** A phone held upright: its row of pages. */
  phonePages: '.wt-nav',

  // The start page.
  watchAlone: '[data-wt="watch-alone"]',
  startPick: '[data-wt="pick-film"]',
  startRoom: '[data-wt="start"]',
  hostName: '[data-tour="your-name"]',
  newFace: '[data-wt="new-face"]',
  roomName: '[data-wt="room-code"], [data-wt="room-code-input"]',
  roomDice: '[data-wt="room-dice"]',
  joinByLink: '[data-wt="join-by-link"]',
  joinCode: 'input[data-wt="join-code"]',
  joinSubmit: '[data-wt="join-submit"]',
  recentFilm: '[data-wt="recent-film"]',
  linkFolder: '[data-wt="link-folder"]',

  // At somebody's door.
  ticket: '[data-tour="ticket"]',
  doorJoin: '[data-wt="join"]',
  doorOwnRoom: '[data-wt="start-own"]',
  knockSteps: '[data-tour="knock"]',
  cancelKnock: '[data-wt="cancel-knock"]',
  openMyself: '[data-wt="open-myself"]',
  otherRoom: '[data-wt="other-room"]',
  knockAgain: '[data-wt="knock-again"]',
  backToStart: '[data-wt="closed-ok"]',
  connection: '[data-wt="connection"]',

  // The ways on from any page. Those in the menu on the title are there only
  // while it is open.
  title: '[data-wt="film-title"]',
  titleMenu: '.wt-film-menu',
  menuStart: '[data-wt="welcome"]',
  menuPick: '[data-wt="open-video"]',
  library: '[data-wt="library"]',
  more: '[data-wt="more"]',
  help: '[data-tour="tutorials"]',
  people: '[data-wt="people"]',
  invite: '[data-wt="invite"]',
  chat: '[data-wt="chat"]',
  phoneChat: '[data-wt="phone-chat"]',
  makeRoom: '[data-wt="to-the-door"]',

  // The room.
  roomLabel: '[data-wt="room"]',
  inviteCard: '[data-tour="share-invite"]',
  inviteCopy: '[data-wt="invite-copy"]',
  inviteShare: '[data-wt="invite-share"]',
  knocks: '[data-wt="knocks"]',
  // Somebody at the door, wherever the stage prints it: the band, a slip, a sheet's foot.
  knock: '[data-wt="knock"]',
  letIn: '[data-wt="let-in"]',
  showFilm: '[data-wt="show-film"]',
  ownFilm: '[data-state="in-room"] [data-wt="pick-film"]',
  backToFilm: '[data-wt="back-to-film"]',
  watch: '[data-wt="watch"]',

  // The room's card: its tabs, and what is on its pages.
  cardPeople: '[data-wt="tab-people"]',
  cardFilms: '[data-wt="tab-films"]',
  cardHelp: '[data-wt="tab-help"]',
  roomPanel: '[data-wt="room-panel"]',
  // (cards in the sheet, rows on a phone's own page)
  roomCast: '[data-wt="room-panel"] .wt-pcards, [data-wt="room-panel"] .wt-cast',
  personOpen: '[data-wt="person-open"]',
  roomRule: '[data-wt="room-panel"] [data-tour="room-rule"]',
  leave: '[data-wt="room-panel"] [data-wt="leave"]',
  filmsPage: '[data-wt="films-page"]',
  showing: '[data-wt="films-page"] [data-tour="showing"]',
  sidebar: 'aside[data-efm="file-sidebar"]',
  sidebarButtons: 'aside[data-efm="file-sidebar"] button',
  tree: 'aside[data-efm="file-sidebar"] [role="tree"]',
  treeItems: 'aside[data-efm="file-sidebar"] [role="treeitem"]',

  // The player.
  videos: '#content video',
  bar: '[data-wt="player-bar"]',
  locked: '#content .wt-bar-lock',
  playPause: '#content button[data-wt="play"], #content button[data-wt="pause"]',
  seek: '#content input[aria-label="Seek"]',
  volume: '#content input[aria-label="Volume (yours only)"]',
  volumeInSettings: '[role="dialog"][aria-label="Player settings"] input[aria-label="My volume"]',
  subtitles: '#content button[aria-label="Subtitles"]',
  settings: '#content button[aria-label="Settings"]',
  settingsPanel: '[role="dialog"][aria-label="Player settings"]',
  fullscreen: '#content button[aria-label="Fullscreen"], #content button[aria-label="Exit fullscreen"]',
  share: '#content [data-wt="share"]',
  sharing: '#content [data-wt="sharing"]',
  stopShare: '#content [data-wt="share-stop"]',

  // Somebody else's film.
  source: '#content [role="radiogroup"][aria-label="Source"]',
  sourceStream: '#content [data-wt="source-stream"]',
  sourceCopy: '#content [data-wt="source-copy"]',
  saveCopy: '[data-wt="save-copy"]',
  askRemote: '[data-wt="ask-control"]',
  askRemoteCancel: '[data-wt="ask-cancel"]',
  haveRemote: '[data-wt="has-control"]',
  waiting: '[data-wt="waiting"][data-kind]',

  /** Everything that can be pressed: Pop keeps off it. */
  pressable: 'button, a[href], input, select, textarea, summary, [role="treeitem"], [role="menuitem"]',
  /** What is there to be read. */
  printed: 'h1, h2, h3, p, .wt-kicker, .wt-label, .wt-notice',
} as const;

type SelectorName = keyof typeof SELECTORS;

function hasDocument(): boolean {
  return typeof document !== 'undefined';
}

/** On screen: connected, not display:none / hidden, has a size, and not in the
 *  band while it is folded away. */
function isShown(element: Element | null | undefined): element is HTMLElement {
  if (!element || !element.isConnected || element.closest('[inert]')) return false;
  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function all(name: SelectorName): HTMLElement[] {
  if (!hasDocument()) return [];
  try {
    return [...document.querySelectorAll<HTMLElement>(SELECTORS[name])];
  } catch {
    return [];
  }
}

/** The first element on screen for a selector (players of other tabs stay
 *  mounted but hidden, so "first in the DOM" is not enough). */
function shown(name: SelectorName): HTMLElement | null {
  return all(name).find(isShown) ?? null;
}

/** Any element for a selector, shown or not. */
function any(name: SelectorName): HTMLElement | null {
  return all(name)[0] ?? null;
}

function textOf(element: Element): string {
  return (element.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** The first shown element of `name` whose text contains `text`. */
function withText(name: SelectorName, text: string): HTMLElement | null {
  const wanted = text.toLowerCase();
  return all(name).find((element) => isShown(element) && textOf(element).toLowerCase().includes(wanted)) ?? null;
}

type Page = 'welcome' | 'video' | 'share' | 'empty';

/** Where the user is: the stage says which page is on it. */
function currentPage(): Page {
  return (any('stage')?.dataset.page as Page | undefined) ?? 'empty';
}

/** The band is called "Room <code>, <n> here" while in a room. */
function roomLabel(): string {
  return any('roomLabel')?.getAttribute('aria-label') ?? '';
}

function inRoom(): boolean {
  return /^Room \S+, \d+ here$/.test(roomLabel());
}

function peopleHere(): number {
  const match = /, (\d+) here$/.exec(roomLabel());
  return match ? Number(match[1]) : 0;
}

/** Knocking, or on the way there. */
function joining(): boolean {
  const state = any('ticket')?.dataset.state;
  return state === 'waiting' || state === 'connecting';
}

/** Somebody waits at the door. */
function hasKnocks(): boolean {
  return any('knocks') !== null || any('knock') !== null;
}

/** The video of the film on screen. */
function visibleVideo(): HTMLVideoElement | null {
  return (shown('videos') as HTMLVideoElement | null) ?? null;
}

function canLinkFolders(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

/** Words that a small screen leaves to a screen reader take up no room. */
function printsWords(button: HTMLElement | null): boolean {
  const words = button?.querySelector('span') ?? null;
  return words === null || words.getBoundingClientRect().width > 8;
}

/**
 * The player hides its controls while a film plays and shows them again on
 * a mouse move. A synthetic move on the controls (it bubbles to the player)
 * brings them back: presentational only, it changes nothing.
 */
function revealPlayerControls(): void {
  const seek = shown('seek') ?? any('seek');
  if (!seek || typeof PointerEvent === 'undefined') return;
  seek.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' }));
}

function click(element: HTMLElement | null): void {
  if (element && !(element as HTMLButtonElement).disabled) element.click();
}

type Rect = { x: number; y: number; width: number; height: number };

const rectOf = (element: Element): Rect => {
  const { x, y, width, height } = element.getBoundingClientRect();
  return { x, y, width, height };
};

/** Where everything of a kind is on the page right now, Pop's own left out. */
function rectsOnPage(name: 'pressable' | 'printed'): Rect[] {
  if (!hasDocument() || typeof window === 'undefined') return [];
  const rects: Rect[] = [];
  for (const element of all(name)) {
    if (!isShown(element) || element.closest('[data-pop-guide]')) continue;
    const rect = rectOf(element);
    if (rect.x >= window.innerWidth || rect.y >= window.innerHeight || rect.x + rect.width <= 0 || rect.y + rect.height <= 0) continue;
    rects.push(rect);
    if (rects.length === 80) break;
  }
  return rects;
}

export {
  any,
  canLinkFolders,
  click,
  currentPage,
  hasKnocks,
  inRoom,
  isShown,
  joining,
  peopleHere,
  printsWords,
  rectOf,
  rectsOnPage,
  revealPlayerControls,
  SELECTORS,
  shown,
  visibleVideo,
  withText,
};
export type { Page, Rect, SelectorName };
