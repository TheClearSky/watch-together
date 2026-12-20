import type { RoomStatus } from '@theclearsky/easy-peer-room';

/** What the front page shows: the start card, or one step on the way into a room. */
type DoorView = 'start' | 'invited' | 'knocking' | 'closed' | 'in-room';

type DoorInput = {
  room: RoomStatus['kind'];
  /** An invite link's code not yet acted on. */
  invited: boolean;
  /** My own room is being opened from the start card. */
  opening: boolean;
};

/**
 * Opening my own room passes through "connecting" too, but nobody is being
 * asked anything: the start card stays, with "Starting…" on its button.
 */
function doorView({ room, invited, opening }: DoorInput): DoorView {
  switch (room) {
    case 'in-room':
      return 'in-room';
    case 'connecting':
      return opening ? 'start' : 'knocking';
    case 'waiting':
      return 'knocking';
    case 'rejected':
    case 'kicked':
    case 'ended':
    case 'error':
      return 'closed';
    case 'idle':
      return invited ? 'invited' : 'start';
  }
}

export { doorView };
export type { DoorView };
