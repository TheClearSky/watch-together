/**
 * What is said to somebody who watches another's film while there is no
 * picture: what is being waited for, what will happen by itself, and what can
 * be done meanwhile. Pure: the same facts always print the same words.
 */
import type { LinkStatus } from '@theclearsky/easy-peer-room';

type StreamFacts = {
  /** Who shows the film. */
  name: string;
  /** Their connection is gone, for now. */
  lost: boolean;
  /** Their browser can stream this film on. */
  streamable: boolean;
  /** …and there is a direct connection to them, which a stream needs. */
  canStream: boolean;
  link: LinkStatus | null;
  /** How long there has been no picture. */
  seconds: number;
};

type StreamWait = {
  kind: 'lost' | 'cannot' | 'linking' | 'stream';
  /** What is going on… */
  line: string;
  /** …and what to expect of it. */
  note: string | null;
  /** What happens next, and what can be done meanwhile. */
  next: string;
  /** Something is still being tried. */
  trying: boolean;
};

/** Longer than a phone on mobile data usually needs. */
const LONG_S = 60;

/**
 * As long as the room goes on trying, which is ALWAYS unless the sharer's
 * browser cannot stream at all, the words never sound final: even when the
 * two networks are judged hopeless, the ordinary connection keeps retrying in
 * the background and often gets through.
 */
function streamWait({ name, lost, streamable, canStream, link, seconds }: StreamFacts): StreamWait {
  const mine = `Meanwhile you can play your own copy: it keeps time with ${name}.`;
  if (lost) {
    return { kind: 'lost', line: `Lost contact with ${name}`, note: 'waiting for them to come back', next: 'The film goes on here by itself when they are back.', trying: true };
  }
  if (!streamable) {
    return { kind: 'cannot', line: `${name}’s browser can’t stream this film`, note: null, next: `Play your own copy of it: it keeps time with ${name}.`, trying: false };
  }
  if (canStream) {
    return { kind: 'stream', line: `Connecting to ${name}’s stream`, note: null, next: `The film starts by itself as soon as it is here. ${mine}`, trying: true };
  }
  const next = `The film starts by itself once you are connected. ${mine}`;
  if (link?.state === 'failed') {
    return { kind: 'linking', line: `Still trying to connect to ${name}`, note: link.feasible === false ? 'your two networks make this hard' : 'this can take a few tries', next, trying: true };
  }
  return { kind: 'linking', line: `Trying to connect to ${name}`, note: seconds >= LONG_S ? 'it takes longer than usual, and goes on' : 'mobile data can take a minute', next, trying: true };
}

/** What became of a film I was watching. */
type Ending = 'stopped' | 'left' | 'lost' | 'gone';

function endingWords(how: Ending, name: string): string {
  switch (how) {
    case 'stopped':
      return `${name} stopped showing it.`;
    case 'left':
      return `${name} left the room.`;
    case 'lost':
      return `Contact with ${name} was lost. If they come back, it goes on here.`;
    case 'gone':
      return 'It is not shown any more.';
  }
}

/** Something to say about my own copy, or about the film itself. */
type ShareNote =
  | { kind: 'switched'; to: string }
  | { kind: 'checking'; file: string }
  | { kind: 'different'; file: string }
  | { kind: 'unreadable'; file: string; why: string }
  /** The film's own fingerprint is not here yet. */
  | { kind: 'early' };

function noteWords(note: ShareNote, { name, title }: { name: string; title: string }): { strong: string; text: string | null; bad: boolean } {
  switch (note.kind) {
    case 'switched':
      return { strong: `${name} switched to ${note.to}`, text: null, bad: false };
    case 'checking':
      return { strong: `Checking ${note.file}…`, text: null, bad: false };
    case 'different':
      return { strong: `${note.file} is not the same file as ${title}.`, text: 'Its size or its contents are different, so the two could not keep time.', bad: true };
    case 'unreadable':
      return { strong: `Couldn’t read ${note.file}.`, text: note.why || null, bad: true };
    case 'early':
      return { strong: `Still reading ${title}`, text: 'Try again in a moment.', bad: false };
  }
}

export { endingWords, LONG_S, noteWords, streamWait };
export type { Ending, ShareNote, StreamFacts, StreamWait };
