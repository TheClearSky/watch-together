import type { RoomStatus } from '@theclearsky/easy-peer-room';

/**
 * Which of the app's four pages is up. One pure rule, so every part of the
 * shell (and the tests) agrees:
 *   stage  in a room, with or without a film on
 *   join   on the way into someone's room: invited, knocking, or turned away
 *   solo   a film open, no room
 *   start  neither
 * A film opened while an invitation waits is still solo: the film is what you
 * asked for last, and the invitation stays one click away on the start page.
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
  if (room !== 'idle' && room !== 'connecting') return 'join'; // knocking, or an answer still to read
  if (filmOpen) return 'solo';
  return invited ? 'join' : 'start';
}

export { shellMode };
export type { ShellMode };
