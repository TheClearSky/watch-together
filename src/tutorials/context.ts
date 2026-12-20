import { TUTORIAL_IDS } from './catalog';
import type { TutorialId } from './catalog';

/**
 * Which tutorials to offer FIRST, for where the visitor is. The app works out
 * the context from its own state; this is a pure mapping.
 *
 *  where                                  offered first
 *  start page                             What is it? · Create a room · Join · Open a film
 *  start page, a folder is linked         Create a room · Join · Open a film · What is it?
 *  at somebody's door                     Join · Watch what they show · What is it?
 *  a room with no film on, mine           Create a room (its invitation) · Show a film · Your room
 *  a room with no film on, not mine       Watch what they show · [Show a film] · What is it?
 *  my film, in a room                     Show a film · [Your room] · Player
 *  my film, in a room where I may not     Player · Watch what they show
 *  somebody else's film                   Watch what they show · Player · [Your room]
 *  my film, on my own                     Player · Create a room · Open a film
 *  nothing (a film that is gone)          Open a film · What is it? · …
 */

type TutorialContext = {
  readonly page: 'welcome' | 'video' | 'share' | 'empty';
  /** On the way into somebody's room: invited, knocking, or turned away. */
  readonly atDoor: boolean;
  readonly inRoom: boolean;
  readonly isOwner: boolean;
  readonly canShare: boolean;
  readonly hasFolder: boolean;
};

type TutorialChoice = {
  /** For this page, most relevant first. */
  readonly forThisPage: TutorialId[];
  /** Every tutorial, in catalogue order (the Help page shows the ones not
   *  already listed above under "All the others"). */
  readonly all: TutorialId[];
};

function forPage({ page, atDoor, inRoom, isOwner, canShare, hasFolder }: TutorialContext): TutorialId[] {
  const mine: TutorialId[] = inRoom && isOwner ? ['owner-controls'] : [];
  switch (page) {
    case 'video':
      if (!inRoom) return ['player-basics', 'create-room', 'open-video'];
      return canShare ? ['share-tab', ...mine, 'player-basics'] : ['player-basics', 'watch-share'];
    case 'share':
      return ['watch-share', 'player-basics', ...mine];
    case 'welcome':
      if (inRoom) return isOwner ? ['create-room', 'share-tab', 'owner-controls'] : ['watch-share', ...(canShare ? (['share-tab'] as const) : []), 'welcome-tour'];
      if (atDoor) return ['join-room', 'watch-share', 'welcome-tour'];
      return hasFolder ? ['create-room', 'join-room', 'open-video', 'welcome-tour'] : ['welcome-tour', 'create-room', 'join-room', 'open-video'];
    case 'empty':
      return inRoom ? ['open-video', 'watch-share', ...mine] : ['open-video', 'welcome-tour', 'create-room', 'join-room'];
  }
}

function tutorialsForContext(context: TutorialContext): TutorialChoice {
  return { forThisPage: forPage(context), all: [...TUTORIAL_IDS] };
}

export { tutorialsForContext };
export type { TutorialChoice, TutorialContext };
