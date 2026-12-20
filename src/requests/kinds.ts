import { KNOCK_WINDOW_MS } from '../ui/expiry';
import type { Ask, AskKind } from './model';

/** What each kind of request says. */
type AskWords = {
  /** Beside the name: "At the door". */
  kicker: string;
  yes: string;
  later: string;
  no: string;
  /** Read out when it arrives. */
  arrived(names: string): string;
  /** Someone else said yes. */
  settled(name: string): string;
};

const ASK_WORDS: Record<AskKind, AskWords> = {
  door: {
    kicker: 'At the door',
    yes: 'Let in',
    later: 'Not now',
    no: 'Decline',
    arrived: (names) => `${names} at the door`,
    settled: (name) => `${name} is in`,
  },
};

/** "Meera is", "Meera and Ravi are", "Meera, Ravi and Dev are". */
function namesAre(names: readonly string[]): string {
  if (names.length < 2) return `${names[0] ?? ''} is`;
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} are`;
}

/** Somebody knocking. The room gives a knock up after the same time. */
const knock = (request: { memberId: string; name: string; since: number }): Ask => ({
  kind: 'door',
  from: request.memberId,
  name: request.name,
  since: request.since,
  windowMs: KNOCK_WINDOW_MS,
});

export { ASK_WORDS, knock, namesAre };
