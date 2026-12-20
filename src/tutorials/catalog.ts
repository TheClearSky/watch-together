/**
 * The tutorials the app ships, as the MENU needs them: id, title, length.
 *
 * This file is in the main chunk (the Help page lists these); the
 * scripts themselves are loaded only when a tutorial starts. A unit test
 * checks that every entry here matches its script (title, minutes,
 * revision), so the two can't drift.
 */

const TUTORIAL_IDS = [
  'welcome-tour',
  'open-video',
  'create-room',
  'join-room',
  'player-basics',
  'share-tab',
  'owner-controls',
  'watch-share',
] as const;

type TutorialId = (typeof TUTORIAL_IDS)[number];

type TutorialMeta = {
  readonly id: TutorialId;
  readonly title: string;
  readonly minutes: number;
  /** Bumped with the script's `revision`, so that nobody resumes in the middle of another text. Ticks stay. */
  readonly revision: number;
};

const TUTORIAL_META: Readonly<Record<TutorialId, TutorialMeta>> = {
  'welcome-tour': { id: 'welcome-tour', title: 'What is watch-together?', minutes: 1, revision: 2 },
  'open-video': { id: 'open-video', title: 'Open a film or a folder', minutes: 1, revision: 2 },
  'create-room': { id: 'create-room', title: 'Create a room and invite', minutes: 2, revision: 5 },
  'join-room': { id: 'join-room', title: 'Join a room', minutes: 1, revision: 4 },
  'player-basics': { id: 'player-basics', title: 'Player basics', minutes: 2, revision: 2 },
  'share-tab': { id: 'share-tab', title: 'Show a film to the room', minutes: 1, revision: 2 },
  'owner-controls': { id: 'owner-controls', title: 'Let people in, set the rules', minutes: 2, revision: 3 },
  'watch-share': { id: 'watch-share', title: 'Watch what they show', minutes: 2, revision: 3 },
};

function isTutorialId(value: unknown): value is TutorialId {
  return typeof value === 'string' && (TUTORIAL_IDS as readonly string[]).includes(value);
}

export { isTutorialId, TUTORIAL_IDS, TUTORIAL_META };
export type { TutorialId, TutorialMeta };
