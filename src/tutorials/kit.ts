import { defineKit } from '@theclearsky/easy-tutorial-builder';
import type { JsonArgs, KitTutorial } from '@theclearsky/easy-tutorial-builder';
import {
  any,
  canLinkFolders,
  click,
  currentPage,
  hasKnocks,
  inRoom,
  isShown,
  joining,
  peopleHere,
  revealPlayerControls,
  shown,
  visibleVideo,
  withText,
} from './dom';

/**
 * The app's tutorial vocabulary: everything a script may point at, wait
 * for, ask about or ask for. Scripts can ONLY name these.
 *
 * Every target is found from what the app already renders for people (see
 * `dom.ts`). Events come from watching the page (`observeApp`): clicks on
 * known targets, the visible video playing or pausing. Everything else is a
 * predicate the library polls (`when` transitions, `skipIf`).
 */

/** On the start page, and not at somebody's door. */
const onStart = () => shown('watchAlone') !== null;

/** Targets without arguments: these also report `clicked` events. */
const plainTargets = {
  // The start page.
  'start.pickFilm': () => (onStart() ? shown('startPick') : null),
  'start.alone': () => shown('watchAlone'),
  'start.empty': () => shown('startRoom'),
  'start.name': () => shown('hostName'),
  'start.face': () => shown('newFace'),
  'start.roomName': () => shown('roomName'),
  'start.roomDice': () => shown('roomDice'),
  'start.joinByLink': () => shown('joinByLink'),
  'start.joinCode': () => shown('joinCode'),
  'start.joinSubmit': () => shown('joinSubmit'),
  'start.recentFilm': () => shown('recentFilm'),
  'start.linkFolder': () => shown('linkFolder'),

  // At somebody's door.
  'door.join': () => shown('doorJoin'),
  'door.ownRoom': () => shown('doorOwnRoom') ?? shown('otherRoom'),
  'door.steps': () => shown('knockSteps'),
  'door.cancel': () => shown('cancelKnock'),
  'door.openMyself': () => shown('openMyself'),
  'door.again': () => shown('knockAgain'),
  'door.back': () => shown('backToStart'),
  'door.connection': () => shown('connection'),
  'door.pickFilm': () => (onStart() || inRoom() ? null : shown('startPick')),

  // The ways on. While the room's card is open the band is out of reach: the
  // card's own tab does the same.
  'go.library': () => shown('cardFilms') ?? shown('library') ?? shown('more'),
  'go.people': () => shown('cardPeople') ?? shown('people'),
  'go.help': () => shown('cardHelp') ?? shown('help') ?? shown('more'),
  'go.invite': () => shown('invite'),
  'go.chat': () => shown('chat') ?? shown('phoneChat'),
  'go.title': () => shown('title'),
  /** The menu on the title, or the title until it is open. */
  'go.startPage': () => shown('menuStart') ?? shown('title'),
  'go.pickAnother': () => shown('menuPick') ?? shown('title'),
  'go.titleMenu': () => shown('titleMenu'),
  /** On my own film: make it a room. */
  'go.makeRoom': () => (inRoom() ? null : shown('makeRoom')),

  // The library.
  'library.sidebar': () => shown('sidebar'),
  'library.tree': () => shown('tree'),
  'library.linkFolder': () => withText('sidebarButtons', 'Link folder'),

  // The room.
  'room.invitation': () => shown('inviteCard'),
  'room.inviteCopy': () => shown('inviteCopy'),
  'room.inviteShare': () => shown('inviteShare'),
  'room.pickFilm': () => (inRoom() ? (shown('showFilm') ?? shown('ownFilm')) : null),
  'room.backToFilm': () => shown('backToFilm'),
  /** A film somebody shows, and is not on my screen. */
  'room.watch': () => shown('watch'),
  /** Who is at the door, with the answers. */
  'room.door': () => shown('knock'),
  'room.letIn': () => shown('letIn'),
  'room.panel': () => shown('roomPanel'),
  'room.people': () => shown('roomCast'),
  'room.person': () => shown('personOpen'),
  'room.rule': () => shown('roomRule'),
  'room.leave': () => shown('leave'),
  'room.showing': () => shown('showing'),

  // The player.
  'player.playPause': () => shown('playPause'),
  'player.locked': () => shown('locked'),
  'player.seek': () => shown('seek'),
  /** The slider; a phone has it in the settings. */
  'player.volume': () => shown('volume') ?? shown('settings'),
  'player.subtitles': () => shown('subtitles'),
  'player.settings': () => shown('settings'),
  'player.settingsPanel': () => shown('settingsPanel'),
  'player.fullscreen': () => shown('fullscreen'),
  'player.share': () => shown('share'),
  /** "Showing · 2 on stream" and the button that stops it. */
  'player.sharing': () => shown('stopShare')?.parentElement ?? null,

  // Somebody else's film.
  'share.source': () => shown('source'),
  'share.stream': () => shown('sourceStream'),
  'share.myCopy': () => shown('sourceCopy'),
  'share.ask': () => {
    const ask = shown('askRemote');
    // Off while somebody else has the remote.
    return ask?.getAttribute('aria-disabled') === 'true' ? null : ask;
  },
  'share.cancelAsk': () => shown('askRemoteCancel'),
  'share.saveCopy': () => shown('saveCopy'),
  'share.waiting': () => shown('waiting'),
} satisfies Record<string, () => HTMLElement | null>;

type PlainTarget = keyof typeof plainTargets;

function isPlainTarget(name: unknown): name is PlainTarget {
  return typeof name === 'string' && Object.prototype.hasOwnProperty.call(plainTargets, name);
}

function str(args: JsonArgs, key: string): string {
  const value = args[key];
  return typeof value === 'string' ? value : '';
}

const tutorialKit = defineKit({
  targets: plainTargets,
  events: ['clicked', 'video.play', 'video.pause', 'video.volume'],
  predicates: {
    /** `{page}`: welcome | video | share | empty. */
    'page.is': (args: JsonArgs) => currentPage() === str(args, 'page'),
    /** The start page, and not somebody's door. */
    'page.start': () => onStart(),
    /** `{target}`: a plain target is on screen now. */
    shown: (args: JsonArgs) => {
      const name = str(args, 'target');
      return isPlainTarget(name) && isShown(plainTargets[name]());
    },
    'room.in': () => inRoom(),
    'room.joining': () => joining(),
    /** `{n}` */
    'room.peopleAtLeast': (args: JsonArgs) => peopleHere() >= (typeof args.n === 'number' ? args.n : 1),
    'room.panelOpen': () => shown('roomPanel') !== null,
    'room.isOwner': () => shown('roomRule') !== null,
    'room.hasRequests': () => hasKnocks(),
    /** Something that could be a code or a link is in the field. */
    'start.codeValid': () => {
      const submit = shown('joinSubmit') as HTMLButtonElement | null;
      return submit !== null && !submit.disabled;
    },
    'library.open': () => shown('filmsPage') !== null,
    'library.hasVideos': () => shown('treeItems') !== null,
    'video.open': () => shown('bar') !== null,
    'video.playing': () => {
      const video = visibleVideo();
      return video !== null && !video.paused && !video.ended;
    },
    'video.fullscreen': () => typeof document !== 'undefined' && document.fullscreenElement !== null,
    'player.settingsOpen': () => shown('settingsPanel') !== null,
    'player.sharing': () => shown('stopShare') !== null,
    /** I may not show films here: the button is there, and says why. */
    'player.mayNotShare': () => shown('share')?.getAttribute('aria-disabled') === 'true',
    'share.open': () => currentPage() === 'share',
    'share.hasRemote': () => any('haveRemote') !== null,
    'layout.phone': () => any('phonePages') !== null,
    'folders.supported': () => canLinkFolders(),
  },
  assists: {
    // Non-destructive helpers, offered as "Show me": never run silently.
    openLibrary: () => {
      if (shown('filmsPage') === null) click(plainTargets['go.library']());
    },
    openRoomPanel: () => {
      if (shown('roomPanel') === null && inRoom()) click(plainTargets['go.people']());
    },
    openSettings: () => {
      revealPlayerControls();
      if (shown('settingsPanel') === null) click(shown('settings'));
    },
    showControls: () => revealPlayerControls(),
  },
  capabilities: ['rooms', 'player', 'sharing', 'library'],
});

type AppTutorial = KitTutorial<typeof tutorialKit>;

/**
 * Watch the page and turn what the user does into kit events. Returns the
 * cleanup. Capture phase: it sees a click before the app re-renders (the
 * element is still there), and it sees media events, which don't bubble.
 */
function observeApp(kit: typeof tutorialKit = tutorialKit): () => void {
  if (typeof document === 'undefined') return () => {};
  const names = Object.keys(plainTargets) as PlainTarget[];
  const onClick = (event: MouseEvent) => {
    const node = event.target;
    if (!(node instanceof Node)) return;
    for (const name of names) {
      let element: HTMLElement | null = null;
      try {
        element = plainTargets[name]();
      } catch {
        element = null;
      }
      if (element?.contains(node)) kit.bus.emit('clicked', { target: name });
    }
  };
  const fromContent = (event: Event) => {
    const node = event.target;
    return node instanceof HTMLMediaElement && node.closest('#content') !== null;
  };
  const onPlay = (event: Event) => fromContent(event) && kit.bus.emit('video.play');
  const onPause = (event: Event) => fromContent(event) && kit.bus.emit('video.pause');
  const onVolume = (event: Event) => fromContent(event) && kit.bus.emit('video.volume');
  document.addEventListener('click', onClick, true);
  document.addEventListener('play', onPlay, true);
  document.addEventListener('pause', onPause, true);
  document.addEventListener('volumechange', onVolume, true);
  return () => {
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('play', onPlay, true);
    document.removeEventListener('pause', onPause, true);
    document.removeEventListener('volumechange', onVolume, true);
  };
}

export { isPlainTarget, observeApp, plainTargets, tutorialKit };
export type { AppTutorial, PlainTarget };
