import type { AppTutorial } from '../kit';

/** Data only: create a room, invite people, let them in. */
const createRoom: AppTutorial = {
  format: 1,
  id: 'create-room',
  revision: 5,
  title: 'Create a room and invite',
  summary: 'Open a room around a film, send the link, and decide who gets in.',
  estimatedMinutes: 2,
  requires: ['rooms'],
  steps: [
    { id: 'already', type: 'branch', if: { pred: 'room.in' }, then: 'invite-open', else: 'pick' },
    {
      id: 'pick',
      type: 'point',
      target: { name: 'start.pickFilm' },
      allow: [{ name: 'start.empty' }, { name: 'start.name' }, { name: 'start.face' }, { name: 'start.roomName' }, { name: 'start.roomDice' }, { name: 'start.recentFilm' }],
      skipIf: { not: { pred: 'page.start' } },
      lines: [
        { say: 'Press **Pick a film…** and choose one. A room opens around it, and the film waits until you play it.', mood: 'pointing' },
        { say: 'No film yet? Press **Start without a film**.' },
        { say: 'Press your name, or the room’s, to change it.' },
      ],
      advance: [
        { when: { pred: 'room.in' }, goto: 'opening' },
        { when: { pred: 'shown', args: { target: 'go.makeRoom' } }, goto: 'film-open' },
      ],
      timeoutMs: 25000,
      hint: [{ say: 'The list of files opens in a window of its own. Choose a film there: nothing is uploaded.', mood: 'thinking' }],
    },
    {
      id: 'film-open',
      type: 'point',
      target: { name: 'go.makeRoom' },
      skipIf: { any: [{ pred: 'room.in' }, { not: { pred: 'shown', args: { target: 'go.makeRoom' } } }] },
      lines: [{ say: 'Your film is open. {makeRoom} is the way to the others: the film comes along.', mood: 'pointing' }],
      advance: [{ when: { pred: 'room.in' }, goto: 'opening' }, { when: { pred: 'page.start' }, goto: 'pick' }, { when: { pred: 'shown', args: { target: 'door.ownRoom' } }, goto: 'at-a-door' }],
      timeoutMs: 20000,
      hint: [{ say: 'One moment: the room is being opened.', mood: 'thinking' }],
    },
    {
      id: 'at-a-door',
      type: 'point',
      target: { name: 'door.ownRoom' },
      allow: [{ name: 'door.cancel' }, { name: 'door.back' }],
      skipIf: { any: [{ pred: 'room.in' }, { pred: 'page.start' }] },
      lines: [{ say: 'You are at the door of somebody else’s room. This is the way to one of your own.', mood: 'pointing' }],
      advance: [{ when: { pred: 'room.in' }, goto: 'opening' }, { when: { pred: 'page.start' }, goto: 'pick' }],
    },
    {
      // The opening takes a moment, and the invitation comes with the film.
      id: 'opening',
      type: 'point',
      target: { name: 'room.invitation' },
      skipIf: { pred: 'shown', args: { target: 'room.invitation' } },
      lines: [{ say: 'Your room is opening. Its invitation comes by itself.', mood: 'happy' }],
      advance: [{ when: { pred: 'shown', args: { target: 'room.invitation' } }, goto: 'invite' }],
    },
    {
      id: 'invite-open',
      type: 'point',
      target: { name: 'go.invite' },
      skipIf: { pred: 'shown', args: { target: 'room.invitation' } },
      checkpoint: true,
      lines: [{ say: 'You are in a room. Press **INVITE**: its invitation is there.', mood: 'happy' }],
      advance: [{ when: { pred: 'shown', args: { target: 'room.invitation' } }, goto: 'invite' }],
      next: true,
    },
    {
      id: 'invite',
      type: 'point',
      target: { name: 'room.invitation' },
      skipIf: { not: { pred: 'shown', args: { target: 'room.invitation' } } },
      checkpoint: true,
      lines: [
        { say: 'This is your invitation. Press the card to copy its link, then send it to your friends.', mood: 'excited' },
        { say: '**Share…**, **QR** and **More ways** send it for you.' },
      ],
      advance: [
        { on: { event: 'clicked', args: { target: 'room.inviteCopy' } }, goto: 'next' },
        { when: { not: { pred: 'room.in' } }, goto: 'done' },
        { when: { pred: 'room.hasRequests' }, goto: 'let-in' },
      ],
      next: true,
    },
    {
      id: 'requests',
      type: 'point',
      target: { name: 'go.people' },
      skipIf: { pred: 'room.hasRequests' },
      lines: [
        { say: 'Whoever opens the link asks to come in. {people} counts them, and their name comes up with the answers beside it.', mood: 'pointing' },
        { say: 'Nobody gets in without a yes, and whoever is let in sees your film at once.' },
      ],
      advance: [{ when: { pred: 'room.hasRequests' }, goto: 'let-in' }],
      next: true,
    },
    {
      id: 'let-in',
      type: 'point',
      target: { name: 'room.door' },
      skipIf: { not: { pred: 'room.hasRequests' } },
      lines: [{ say: 'Somebody is at the door! **LET IN** opens it. **NOT NOW** leaves them waiting. {decline}', mood: 'surprised' }],
      advance: [{ when: { not: { pred: 'room.hasRequests' } }, goto: 'done' }],
      next: true,
    },
    {
      id: 'done',
      type: 'end',
      lines: [
        { say: 'Your room is running! **INVITE** brings the invitation back at any time.', mood: 'celebrate' },
        { say: 'Reloading the page is no harm: the room and the film come back. The room lives in the browsers of the people in it, so keep this page open.' },
        { say: 'Next, try *Show a film to the room*.' },
      ],
    },
  ],
};

export { createRoom };
