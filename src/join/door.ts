/**
 * What is said to somebody at a room's door. Pure: the same facts always print
 * the same words, and only what is known is said. A step is ticked when it has
 * happened, never because time has passed.
 */
import { HANDSHAKE_TIMEOUT_MS } from '@theclearsky/easy-peer-room';
import type { RoomStatus } from '@theclearsky/easy-peer-room';

/** A room with somebody in it answers well before this. */
const QUIET_MS = 12_000;

type KnockFacts = {
  code: string;
  /** Came with an invite link, not with a typed code. */
  invited: boolean;
  /** Null while the connections are still being set up. */
  waiting: Extract<RoomStatus, { kind: 'waiting' }> | null;
  /** The connections a knock goes out on are up. */
  sent: boolean;
  offline: boolean;
  /** The room's owner, when the room itself has answered through the relays and they are still there. */
  host: string | null;
  /** When somebody in the room was first known to have the knock. */
  heardAt: number | null;
  /** ... but whoever it was is not there any more. */
  left: boolean;
  /** I have been in this room before. */
  known: boolean;
  now: number;
};

/**
 *   sending   not out yet
 *   offline   ... and it cannot go out
 *   waiting   out, nobody has heard it; silence is still normal
 *   quiet     ... and has lasted long enough to offer other ways, or whoever had heard it is gone
 *   blocked   found the room, no path to it
 *   heard     somebody has it and decides
 *   overdue   ... but has let its time run out
 */
type KnockPhase = 'sending' | 'offline' | 'waiting' | 'quiet' | 'blocked' | 'heard' | 'overdue';
type StepState = 'done' | 'now' | 'next' | 'stuck';
/** `code` is printed after the text, in one piece. */
type KnockStep = { state: StepState; text: string; code?: string; clock?: boolean };

type Knock = {
  phase: KnockPhase;
  seconds: number;
  /** Under the clock. */
  kicker: string;
  steps: KnockStep[];
  note: string | null;
  /** For screen readers, once for each phase. */
  spoken: string;
};

/** A knock usually arrives within this; the clock's numeral is full then. */
const MINUTE_S = 60;

function phaseOf({ waiting, sent, offline, host, heardAt, left, now }: KnockFacts): KnockPhase {
  if (!waiting || !sent) return offline ? 'offline' : 'sending';
  if (waiting.heard > 0 || host !== null) return heardAt !== null && now - heardAt >= HANDSHAKE_TIMEOUT_MS ? 'overdue' : 'heard';
  if (offline) return 'offline';
  if ((waiting.unreachable ?? 0) > 0) return 'blocked';
  return left || now - waiting.since >= QUIET_MS ? 'quiet' : 'waiting';
}

function knockWords(facts: KnockFacts): Knock {
  const { code, invited, waiting, sent, host, left, known, now } = facts;
  const phase = phaseOf(facts);
  const seconds = waiting ? Math.max(0, Math.floor((now - waiting.since) / 1000)) : 0;
  const out = waiting !== null && sent;
  const heard = phase === 'heard' || phase === 'overdue';
  const long = seconds >= MINUTE_S;
  const who = host ?? 'Someone in the room';

  const steps: KnockStep[] = [
    { state: 'done', text: invited ? 'Invite opened: room ' : 'Going to room ', code },
    out ? { state: 'done', text: 'Knock sent' } : { state: phase === 'offline' ? 'stuck' : 'now', text: phase === 'offline' ? 'The knock can’t go out' : 'Sending your knock' },
    heard
      ? { state: 'done', text: host ? `The room is open: ${host} is there` : 'Someone in the room has heard it' }
      : phase === 'blocked'
        ? { state: 'stuck', text: 'Found the room, but not a way in' }
        : { state: out && phase !== 'offline' ? 'now' : 'next', text: 'Waiting for someone in the room to hear it', clock: out && phase !== 'offline' },
    heard ? { state: 'now', text: `Waiting for ${host ?? 'them'} to let you in`, clock: true } : { state: 'next', text: 'Someone in the room lets you in' },
  ];

  const keepOpen = 'Whoever made the room has to keep it open on their screen; on a phone, with the screen on.';
  const notes: Record<KnockPhase, string | null> = {
    sending: null,
    offline: 'You seem to be offline. The knock goes out by itself when you are back.',
    waiting: 'The first knock into a room can take up to about a minute to arrive. Keep this page open.',
    quiet: left
      ? 'Whoever heard your knock can’t be reached any more. It stays out, and reaches whoever opens the room next.'
      : !long
      ? 'The first knock into a room can take up to about a minute to arrive. Keep this page open.'
      : known
        ? keepOpen
        : `Still no answer. ${keepOpen} Or the ${invited ? 'invitation is an old one' : 'code has a typo'}.`,
    blocked: 'Your networks can’t connect directly, as often on mobile data. Use the same Wi-Fi or one phone’s hotspot, or add a relay server of your own.',
    heard: 'Keep this page open. Once you are in, the film they show opens by itself.',
    overdue: `${who} has not answered. Maybe they only see the film: tell them another way, or knock again.`,
  };
  const spoken: Record<KnockPhase, string> = {
    sending: `Sending your knock to ${code}.`,
    offline: 'You seem to be offline.',
    waiting: 'Knock sent. Waiting for someone in the room to hear it.',
    quiet: left ? 'Whoever heard your knock can’t be reached any more.' : known ? '' : 'Nobody has answered yet.', // of a room I know, the slip under the card says it
    blocked: 'Found the room, but your networks can’t connect directly.',
    heard: host ? `The room is open. Waiting for ${host} to let you in.` : 'Someone in the room has heard your knock. Waiting for them to let you in.',
    overdue: `${who} has not answered yet.`,
  };
  return { phase, seconds, kicker: heard ? 'At the door' : long || !out || left ? 'Knocking' : 'Knocking · up to about a minute', steps, note: notes[phase], spoken: spoken[phase] };
}

/** Why a door is closed, and the way on. */
type Ending = {
  /** What happened. */
  why: string;
  /** What that means, or what helps. */
  next: string;
  /** Doing it once more makes sense; its button. */
  again: string | null;
  /** The failure in the browser's own words. */
  detail?: string;
};

type EndingFacts = {
  status: RoomStatus;
  /** The owner of the room I knocked at, when it answered. */
  host: string | null;
  /** ... and has gone since. */
  hostLeft: boolean;
};

function endingWords({ status, host, hostLeft }: EndingFacts): Ending {
  switch (status.kind) {
    case 'rejected':
      if (status.reason === 'banned') return { why: 'You were removed from that room.', next: 'It can’t be joined again from this browser. A new room can.', again: null };
      if (status.reason === 'timeout') return { why: 'Nobody let you in in time.', next: 'They may not have seen it. Tell them another way, and knock again.', again: 'Knock again' };
      // The room turns everybody at the door away when it closes.
      if (hostLeft) return { why: `${host ?? 'The owner'} left before anyone let you in.`, next: 'Knock again if someone else is still there, or when they are back.', again: 'Knock again' };
      return { why: 'Your request to join was declined.', next: 'If that was a mistake, tell whoever invited you.', again: null };
    case 'kicked':
      return { why: 'You were removed from the room.', next: 'It can’t be joined again from this browser. A new room can.', again: null };
    case 'ended':
      return { why: host ? `${host} ended the room.` : 'The owner ended the room.', next: 'It is over for everyone in it.', again: null };
    default:
      return {
        why: 'Something went wrong connecting to the room.',
        next: 'Try again. If it keeps happening, reload the page.',
        again: 'Try again',
        detail: status.kind === 'error' && status.message ? status.message : undefined,
      };
  }
}

export { endingWords, knockWords, QUIET_MS };
export type { Ending, Knock, KnockFacts, KnockPhase, KnockStep };
