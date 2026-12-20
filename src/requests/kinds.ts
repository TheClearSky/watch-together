import { CONTROL_WAIT_MS } from '../share/shareController';
import { COPY_WAIT_MS } from '../transfer/downloads';
import { KNOCK_WINDOW_MS } from '../ui/expiry';
import type { Ask, AskKind } from './model';

/** What each kind of request says. */
type AskWords = {
  /** Beside the name: "At the door". */
  kicker: string;
  yes: string;
  /** Out of the way, nobody is told. Only where it can wait. */
  later?: string;
  no: string;
  /** Read out when it arrives. */
  arrived(names: readonly string[]): string;
  /** Someone else said yes. */
  settled(name: string): string;
  /** The hooks tests and tutorials find the line and its answers by. */
  hooks: { line: string; yes: string; no: string };
};

const ASK_WORDS: Record<AskKind, AskWords> = {
  door: {
    kicker: 'At the door',
    yes: 'Let in',
    later: 'Not now',
    no: 'Decline',
    arrived: (names) => `${namesAre(names)} at the door`,
    settled: (name) => `${name} is in`,
    hooks: { line: 'knock', yes: 'let-in', no: 'decline' },
  },
  remote: {
    kicker: 'Asks for the remote',
    yes: 'Give',
    no: 'No',
    arrived: (names) => `${joined(names)} ${names.length > 1 ? 'ask' : 'asks'} for the remote`,
    settled: (name) => `${name} has the remote`,
    hooks: { line: 'remote-ask', yes: 'control-allow', no: 'control-no' },
  },
  copy: {
    kicker: 'Wants a copy',
    yes: 'Send',
    no: 'No',
    arrived: (names) => `${joined(names)} ${names.length > 1 ? 'want' : 'wants'} a copy of the film`,
    settled: (name) => `${name} has a copy`,
    hooks: { line: 'copy-ask', yes: 'copy-send', no: 'copy-no' },
  },
};

/** "Meera", "Meera and Ravi", "Meera, Ravi and Dev". */
function joined(names: readonly string[]): string {
  if (names.length < 2) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** "Meera is", "Meera and Ravi are". */
const namesAre = (names: readonly string[]) => `${joined(names)} ${names.length > 1 ? 'are' : 'is'}`;

/** A request in one sentence: "Asha wants a copy of Spirited Evening.mp4, 1.4 GB". */
function askSentence(ask: Ask): string {
  const what = ASK_WORDS[ask.kind].kicker.toLowerCase();
  if (ask.kind === 'door') return `${ask.name}, ${what}`;
  return `${ask.name} ${what}${ask.detail ? ` of ${ask.detail.name}, ${ask.detail.size}` : ''}`;
}

/** The kicker where there is no room for the file's name: "Wants a copy · 1.4 GB". */
const shortKicker = (ask: Ask) => `${ASK_WORDS[ask.kind].kicker}${ask.detail ? ` · ${ask.detail.size}` : ''}`;

/** Somebody knocking. The room gives a knock up after the same time. */
const knock = (request: { memberId: string; name: string; since: number }): Ask => ({
  kind: 'door',
  from: request.memberId,
  name: request.name,
  since: request.since,
  windowMs: KNOCK_WINDOW_MS,
});

/** Somebody who wants the remote of a film I show. */
const remoteAsk = (shareId: string, request: { memberId: string; name: string; since: number }, seed: number): Ask => ({
  kind: 'remote',
  from: request.memberId,
  name: request.name,
  seed,
  about: shareId,
  since: request.since,
  windowMs: CONTROL_WAIT_MS,
});

/** Somebody who wants the file of a film I show. */
const copyAsk = (transfer: { id: string; peer: string; peerName: string; name: string; since: number }, size: string, seed: number): Ask => ({
  kind: 'copy',
  from: transfer.peer,
  name: transfer.peerName,
  seed,
  about: transfer.id,
  detail: { name: transfer.name, size },
  since: transfer.since,
  windowMs: COPY_WAIT_MS,
});

export { ASK_WORDS, askSentence, copyAsk, knock, namesAre, remoteAsk, shortKicker };
