import type { RoomStatus } from '@theclearsky/easy-peer-room';

/**
 * Which of the app's four pages is up. One pure rule, so every part of the
 * shell (and the tests) agrees:
 *   stage  in a room, with or without a film on
 *   solo   a film open, no room
 *   join   on the way into someone's room: invited, knocking, or turned away
 *   start  neither
 * A film opened while you wait at a door is still solo: the film is what you
 * asked for last, and the door stays one click away.
 */
type ShellMode = 'start' | 'join' | 'stage' | 'solo';

type ShellInput = {
  room: RoomStatus['kind'];
  /** An invite link's code not yet acted on. */
  invited: boolean;
  /** A film tab is the active one (a file, an opened video, a shared film). */
  filmOpen: boolean;
};

function shellMode({ room, invited, filmOpen }: ShellInput): ShellMode {
  if (room === 'in-room') return 'stage';
  if (filmOpen) return 'solo';
  if (room !== 'idle' && room !== 'connecting') return 'join'; // knocking, or an answer still to read
  return invited ? 'join' : 'start';
}

export { shellMode };
export type { ShellMode };
