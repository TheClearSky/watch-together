/**
 * How the tutorials find things in the app WITHOUT the app marking them:
 * accessible names (aria-label), roles, the folder library's `data-efm`
 * hooks, and visible text. Every selector lives in `SELECTORS` so a unit
 * test can check them all, and the real-Chrome check runs each one through
 * the browser's own parser.
 *
 * Everything here must be cheap (it runs every frame / tick while a step
 * shows) and must never throw — a broken lookup means "not on screen".
 */

const SELECTORS = {
  // On the band and on the start page's front row; those in the menu on the
  // title are there only while it is open.
  stage: '[data-band]',
  headerLibrary: '[data-wt="library"]',
  headerWelcome: '[data-wt="welcome"]',
  headerOpen: '[data-wt="open-video"], [data-wt="pick-film"], [data-wt="show-film"]',
  headerFilm: '[data-wt="film-title"], [data-wt="open-films"]',
  headerRoom: '[data-wt="people"]',
  roomLabel: '[data-wt="room"]',
  knocks: '[data-wt="knocks"]',
  // Somebody at the door, wherever the stage prints it: the band, a slip, a sheet's foot.
  knock: '[data-wt="knock"]',
  letIn: '[data-wt="let-in"]',
  headerTutorials: '[data-tour="tutorials"]',
  welcomeTicket: '[data-tour="ticket"]',
  welcomeInRoom: '[data-tour="ticket"][data-state="in-room"]',
  welcomeStart: '[data-tour="start-room"]',
  welcomeJoinInvite: '[data-tour="join-invite"]',
  welcomeJoinCode: '[data-tour="join-code"]',
  welcomeJoinSubmit: '[data-tour="join-submit"]',
  welcomeName: '[data-tour="your-name"]',
  knockSteps: '[data-tour="knock"]',
  welcomeShareInvite: '[data-tour="share-invite"]',
  welcomeOpenFile: '[data-tour="open-file"]',
  welcomeLinkFolder: '[data-tour="link-folder"]',
  sidebar: 'aside[data-efm="file-sidebar"]',
  sidebarButtons: 'aside[data-efm="file-sidebar"] button',
  tree: 'aside[data-efm="file-sidebar"] [role="tree"]',
  treeItems: 'aside[data-efm="file-sidebar"] [role="treeitem"]',
  tabStrip: '[data-efm="tab-strip"]',
  shareTabs: '[role="tab"][id^="content-tab-share:"]',
  content: '#content',
  videos: '#content video',
  playPause: '#content button[aria-label="Play"], #content button[aria-label="Pause"]',
  seek: '#content input[aria-label="Seek"]',
  volume: '#content input[aria-label="Volume (yours only)"]',
  mute: '#content button[aria-label="Mute"], #content button[aria-label="Unmute"]',
  subtitles: '#content button[aria-label="Subtitles"]',
  settings: '#content button[aria-label="Settings"]',
  settingsPanel: '[role="dialog"][aria-label="Player settings"]',
  fullscreen: '#content button[aria-label="Fullscreen"], #content button[aria-label="Exit fullscreen"]',
  shareButton: '#content [data-wt="share"]',
  stopShare: '#content [data-wt="share-stop"]',
  roomPanel: 'aside[aria-label="Room"]',
  roomSections: 'aside[aria-label="Room"] section',
  roomButtons: 'aside[aria-label="Room"] button',
  roomClose: '[role="dialog"][aria-label="Room"] button[aria-label="Close"]',
  roomShareInvite: 'aside[aria-label="Room"] [data-tour="share-invite"]',
  shareSource: '#content [role="radiogroup"][aria-label="Source"]',
  shareStream: '#content [role="radiogroup"][aria-label="Source"] [data-wt="source-stream"]',
  shareCopy: '#content [role="radiogroup"][aria-label="Source"] [data-wt="source-copy"]',
  contentButtons: '#content button',
  saveCopy: '[data-wt="save-copy"]',
  askRemote: '[data-wt="ask-control"]',
  askRemoteCancel: '[data-wt="ask-cancel"]',
  haveRemote: '[data-wt="has-control"]',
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

/** A room-panel section by the start of its title ("People · 3 here"). */
function roomSection(title: string): HTMLElement | null {
  const wanted = title.toLowerCase();
  return (
    all('roomSections').find((section) => {
      const heading = section.querySelector('h3');
      return heading !== null && isShown(section) && textOf(heading).toLowerCase().startsWith(wanted);
    }) ?? null
  );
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

function joining(): boolean {
  const state = any('welcomeTicket')?.dataset.state;
  return state === 'waiting' || state === 'connecting';
}

/** Somebody waits at the door: the count on PEOPLE. */
function hasJoinRequests(): boolean {
  return any('knocks') !== null;
}

/** The video of the tab on screen. */
function visibleVideo(): HTMLVideoElement | null {
  return (shown('videos') as HTMLVideoElement | null) ?? null;
}

function canLinkFolders(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

function isNarrow(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(max-width: 767px)').matches;
}

/**
 * The player hides its controls while a video plays and shows them again on
 * a mouse move. A synthetic move on the controls (it bubbles to the player)
 * brings them back — presentational only, it changes nothing.
 */
function revealPlayerControls(): void {
  const seek = shown('seek') ?? any('seek');
  if (!seek || typeof PointerEvent === 'undefined') return;
  seek.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' }));
}

function click(element: HTMLElement | null): void {
  if (element && !(element as HTMLButtonElement).disabled) element.click();
}

export {
  any,
  canLinkFolders,
  click,
  currentPage,
  hasJoinRequests,
  inRoom,
  isNarrow,
  isShown,
  joining,
  peopleHere,
  revealPlayerControls,
  roomSection,
  SELECTORS,
  shown,
  textOf,
  visibleVideo,
  withText,
};
export type { Page, SelectorName };
