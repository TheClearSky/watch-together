import type { AppTutorial } from '../kit';

/** Data only: the owner's controls — join requests, who may share, approvers. */
const ownerControls: AppTutorial = {
  format: 1,
  id: 'owner-controls',
  revision: 2,
  title: 'Approve people & who may share',
  summary: "Let people in, and decide who can share — your room's rules.",
  estimatedMinutes: 2,
  requires: ['rooms'],
  steps: [
    { id: 'need-room', type: 'branch', if: { pred: 'room.in' }, then: 'panel', else: 'no-room' },
    {
      id: 'no-room',
      type: 'end',
      outcome: 'aborted',
      lines: [
        { say: "These controls belong to a room's owner.", mood: 'concerned' },
        { say: 'Create a room first — *Create a room and invite* shows how.' },
      ],
    },
    {
      id: 'panel',
      type: 'point',
      target: { name: 'header.room' },
      skipIf: { pred: 'room.panelOpen' },
      lines: [{ say: 'Open the room’s card with **PEOPLE**.', mood: 'pointing' }],
      advance: [{ when: { pred: 'room.panelOpen' }, goto: 'next' }],
      assist: { name: 'openRoomPanel', label: 'Open it for me' },
    },
    { id: 'owner-check', type: 'branch', if: { pred: 'room.isOwner' }, then: 'requests', else: 'not-owner' },
    {
      id: 'not-owner',
      type: 'end',
      outcome: 'aborted',
      lines: [
        { say: "Only the room's owner has these controls.", mood: 'concerned' },
        { say: 'In a room you create, you will.' },
      ],
    },
    { id: 'requests', type: 'branch', if: { pred: 'room.hasRequests' }, then: 'let-in', else: 'invite' },
    {
      id: 'let-in',
      type: 'point',
      target: { name: 'room.door' },
      allow: [{ name: 'header.room' }],
      lines: [
        { say: 'Someone is waiting to get in!', mood: 'surprised' },
        { say: '**Let in** admits them; **Decline** says no.' },
      ],
      advance: [{ when: { not: { pred: 'room.hasRequests' } }, goto: 'people' }],
      assist: { name: 'openRoomPanel', label: 'Open the room’s card' },
      next: true,
    },
    {
      id: 'invite',
      type: 'point',
      target: { name: 'room.copyLink' },
      allow: [{ name: 'header.room' }],
      lines: [
        { say: 'When someone uses your code or link, they are **at the door**, at the foot of the screen.', mood: 'pointing' },
        { say: '**PEOPLE** counts them too, wherever you are in the app.' },
      ],
      advance: [{ when: { pred: 'room.hasRequests' }, goto: 'let-in' }],
      assist: { name: 'openRoomPanel', label: 'Open the room’s card' },
      next: true,
    },
    {
      id: 'people',
      type: 'point',
      target: { name: 'room.people' },
      allow: [{ name: 'header.room' }],
      lines: [
        { say: 'Everyone who joins has a card here. Press one to open it.', mood: 'pointing' },
        { say: 'Decide there whether they **may show films** and **can let people in**. The seals hand the room over, or remove somebody: press and hold.' },
      ],
      advance: [{ on: { event: 'clicked', args: { target: 'header.room' } }, goto: 'next' }],
      assist: { name: 'openRoomPanel', label: 'Open the room’s card' },
      next: true,
    },
    {
      id: 'who-shares',
      type: 'point',
      target: { name: 'room.rule' },
      allow: [{ name: 'header.room' }],
      lines: [
        { say: 'The rule for everyone: **Everyone**, or **Only people I allow**.', mood: 'pointing' },
        { say: "**Always** or **Never** on a person's card wins over it. You can always show films." },
      ],
      advance: [{ on: { event: 'clicked', args: { target: 'header.room' } }, goto: 'next' }],
      assist: { name: 'openRoomPanel', label: 'Open the room’s card' },
      next: true,
    },
    {
      id: 'done',
      type: 'end',
      lines: [{ say: 'Your room, your rules.', mood: 'celebrate' }],
    },
  ],
};

export { ownerControls };
