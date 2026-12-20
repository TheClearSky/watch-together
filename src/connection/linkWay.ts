/** Which way an open connection goes, read from the connection itself. */
import type { Way } from './cardLines';

type Stat = { id: string; type: string; [key: string]: unknown };

/** From one `getStats()` report: the pair of addresses in use, and whether either of them is a relay's. */
function wayOf(stats: Iterable<Stat>): Extract<Way, 'linked' | 'direct' | 'my-relay' | 'their-relay'> {
  const byId = new Map([...stats].map((stat) => [stat.id, stat]));
  const all = [...byId.values()];
  const chosen = all.find(({ type, selectedCandidatePairId }) => type === 'transport' && selectedCandidatePairId)?.selectedCandidatePairId;
  // (Firefox marks the pair itself.)
  const pair = chosen ? byId.get(chosen as string) : all.find(({ type, selected }) => type === 'candidate-pair' && selected === true);
  const mine = pair && byId.get(pair.localCandidateId as string)?.candidateType;
  const theirs = pair && byId.get(pair.remoteCandidateId as string)?.candidateType;
  if (mine === 'relay') return 'my-relay';
  if (theirs === 'relay') return 'their-relay';
  return mine || theirs ? 'direct' : 'linked';
}

export { wayOf };
