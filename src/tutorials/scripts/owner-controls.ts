import type { AppTutorial } from '../kit';

/** Data only: the owner's side of a room: the door, what everybody may do, the way out. */
const ownerControls: AppTutorial = {
  format: 1,
  id: 'owner-controls',
  revision: 3,
  title: 'Let people in, set the rules',
  summary: 'Let people in, and decide what everybody may do in your room.',
  estimatedMinutes: 2,
  requires: ['rooms'],
  steps: [
    { id: 'need-room', type: 'branch', if: { pred: 'room.in' }, then: 'panel', else: 'no-room' },
    {
      id: 'no-room',
      type: 'end',
      outcome: 'aborted',
      lines: [{ say: 'This is about a room of your own. *Create a room and invite* shows how to open one.', mood: 'concerned' }],
    },
    {
      id: 'panel',
      type: 'point',
      target: { name: 'go.people' },
      skipIf: { pred: 'room.panelOpen' },
      lines: [{ say: 'Press {people}: everything about your room is there.', mood: 'pointing' }],
      advance: [{ when: { pred: 'room.panelOpen' }, goto: 'next' }, { when: { not: { pred: 'room.in' } }, goto: 'no-room' }],
      assist: { name: 'openRoomPanel', label: 'Open it for me' },
    },
    { id: 'owner-check', type: 'branch', if: { pred: 'room.isOwner' }, then: 'door', else: 'not-owner' },
    {
      id: 'not-owner',
      type: 'end',
      outcome: 'aborted',
      lines: [{ say: 'Only the owner of a room decides these things. What you may do here is written on this page.', mood: 'concerned' }],
    },
    { id: 'door', type: 'branch', if: { pred: 'room.hasRequests' }, then: 'let-in', else: 'people' },
    {
      id: 'let-in',
      type: 'point',
      target: { name: 'room.door' },
      skipIf: { not: { pred: 'room.hasRequests' } },
      lines: [{ say: 'Somebody is at the door! **LET IN** opens it. **NOT NOW** leaves them waiting. {decline}', mood: 'surprised' }],
      advance: [{ when: { not: { pred: 'room.hasRequests' } }, goto: 'next' }],
      next: true,
    },
    {
      id: 'people',
      type: 'point',
      target: { name: 'room.people' },
      skipIf: { any: [{ pred: 'shown', args: { target: 'room.person' } }, { not: { pred: 'room.panelOpen' } }] },
      lines: [
        { say: 'Everybody in the room stands here, and somebody at the door is counted on {people}.', mood: 'pointing' },
        { say: 'Press a person to see what they may do.' },
      ],
      advance: [{ when: { pred: 'shown', args: { target: 'room.person' } }, goto: 'next' }, { when: { pred: 'room.hasRequests' }, goto: 'let-in' }],
      next: true,
    },
    {
      id: 'person',
      type: 'point',
      target: { name: 'room.person' },
      allow: [{ name: 'room.people' }],
      skipIf: { not: { pred: 'shown', args: { target: 'room.person' } } },
      lines: [
        { say: 'For everybody but yourself you decide: may they show films, and let people in?', mood: 'pointing' },
        { say: 'The seals make them the owner, or remove them. Hold one down, or press it and answer.' },
      ],
      advance: [{ when: { not: { pred: 'shown', args: { target: 'room.person' } } }, goto: 'next' }],
      next: true,
    },
    {
      id: 'rule',
      type: 'point',
      target: { name: 'room.rule' },
      skipIf: { not: { pred: 'room.panelOpen' } },
      lines: [
        { say: '**Everyone** may show films, or **Only people I allow**.', mood: 'pointing' },
        { say: '**Always** or **Never** on one person’s card counts more.' },
      ],
      advance: [{ when: { not: { pred: 'room.panelOpen' } }, goto: 'next' }],
      next: true,
    },
    {
      id: 'leave',
      type: 'point',
      target: { name: 'room.leave' },
      skipIf: { not: { pred: 'room.panelOpen' } },
      lines: [{ say: '**Leave the room…** is the way out. If others are here you are asked first, and one of them becomes the owner.', mood: 'pointing' }],
      advance: [{ when: { not: { pred: 'room.panelOpen' } }, goto: 'next' }],
      next: true,
    },
    {
      id: 'done',
      type: 'end',
      lines: [{ say: 'Your room, your rules!', mood: 'celebrate' }, { say: 'Next, try *Show a film to the room*.' }],
    },
  ],
};

export { ownerControls };
