import { describe, expect, it } from 'vitest';
import { testCard } from '../cardLines';
import type { CardFacts, PersonFacts, RelayFacts } from '../cardLines';
import { wayOf } from '../linkWay';

const NOW = 1_000_000;
const none: RelayFacts = { saved: null, inUse: 'none', problem: null };
const who = (name: string, patch: Partial<PersonFacts> = {}): PersonFacts => ({ id: name, name, way: 'direct', dropped: false, link: null, ...patch });
const card = (room: CardFacts['room'], relay: RelayFacts = none) => testCard({ room, relay, now: NOW }).map(({ mark, text, detail }) => [mark, text, ...(detail ? [detail] : [])]);
const inside = (people: PersonFacts[], relay?: RelayFacts) => card({ kind: 'in', people }, relay);

describe('the test card', () => {
  it('says a direct link is one', () => {
    expect(inside([who('Asha')])).toEqual([['ok', 'Room reachable'], ['ok', 'Direct link to Asha'], ['dash', 'No relay server set']]);
  });
  it('says who gets messages only, and how far a direct link is', () => {
    const messages = 'Ravi: messages only, through the public relays (no stream)';
    const ravi = (link: PersonFacts['link']) => inside([who('Asha'), who('Ravi', { way: 'messages', link })])[2];
    expect(ravi(null)).toEqual(['dash', messages]);
    expect(ravi({ state: 'waiting' })).toEqual(['dash', messages, 'A direct link is tried next.']);
    expect(ravi({ state: 'trying' })).toEqual(['dash', messages, 'A direct link is being tried.']);
    expect(ravi({ state: 'failed', nextTryAt: NOW + 40_000 })).toEqual(['dash', messages, 'The last try at a direct link did not work. Next try in 40 s.']);
    expect(ravi({ state: 'failed' })).toEqual(['dash', messages, 'The last try at a direct link did not work.']);
  });
  it('says when the two networks rule a direct link out, and what helps', () => {
    const ravi = who('Ravi', { way: 'messages', link: { state: 'failed', feasible: false, nextTryAt: NOW + 600_000 } });
    const [, line] = inside([ravi]);
    expect(line[0]).toBe('bad');
    expect(line[2]).toBe('Between your two networks, as they are now, a direct link can’t work. What helps: the same Wi-Fi, one phone’s hotspot, or a relay server of your own. Next try in 10 min.');
    // (Somebody who uses a relay server is not told to get one.)
    expect(inside([ravi], { saved: 'turn:r:1', inUse: 'saved', problem: null })[1][2]).not.toContain('relay server of your own');
  });
  it('says who can’t be reached, and who was never here', () => {
    expect(inside([who('Asha', { way: 'none', dropped: true }), who('Ravi', { way: 'none' })]).map(([mark, text]) => [mark, text])).toEqual([
      ['bad', 'Nobody in the room answers'],
      ['bad', 'Asha can’t be reached'],
      ['dash', 'Ravi is not here'],
      ['dash', 'No relay server set'],
    ]);
  });
  it('tells a relayed connection from a direct one', () => {
    expect(inside([who('Asha', { way: 'my-relay' }), who('Ravi', { way: 'their-relay' }), who('Meera', { way: 'linked' })]).map(([mark, text]) => [mark, text]).slice(1, 4)).toEqual([
      ['ok', 'Asha: through your relay server'],
      ['ok', 'Ravi: through a relay server'],
      ['ok', 'Connected to Meera'],
    ]);
  });
  it('does not call a room reachable before somebody answered', () => {
    expect(card({ kind: 'none' })[0][1]).toBe('You are not in a room');
    expect(card({ kind: 'entering' })[0]).toEqual(['dash', 'Going to the room']);
    expect(card({ kind: 'door', heard: 0, unreachable: 0 })[0]).toEqual(['dash', 'Nobody in the room has answered yet']);
    expect(card({ kind: 'door', heard: 0, unreachable: 1 })[0].slice(0, 2)).toEqual(['bad', 'Found the room, but no way in']);
    expect(card({ kind: 'door', heard: 1, unreachable: 1 })[0].slice(0, 2)).toEqual(['ok', 'Room reachable']);
    expect(inside([])[0].slice(0, 2)).toEqual(['dash', 'Nobody else is in the room']);
  });
  it('says whether a relay server is set, and whether this room uses it', () => {
    const relay = (patch: Partial<RelayFacts>, room: CardFacts['room'] = { kind: 'in', people: [] }) => card(room, { saved: 'turns:relay.example.net:443', inUse: 'saved', problem: null, ...patch }).at(-1);
    expect(relay({})).toEqual(['ok', 'Your relay server: turns:relay.example.net:443']);
    expect(relay({ inUse: 'none' })).toEqual(['dash', 'Your relay server: turns:relay.example.net:443', 'This room does not use it yet. Rejoin to use it.']);
    expect(relay({ inUse: 'another' })?.[2]).toContain('the one before');
    expect(relay({ inUse: 'none' }, { kind: 'none' })).toEqual(['ok', 'Your relay server: turns:relay.example.net:443', 'Used from the next room you go to.']);
    expect(relay({ saved: null, inUse: 'another' })?.[2]).toContain('still uses the one you removed');
    expect(relay({ saved: null, inUse: 'another' }, { kind: 'none' })).toEqual(['dash', 'No relay server set']);
    expect(relay({ problem: 'Relay servers need a username and a password.' })?.[0]).toBe('bad');
  });
});

describe('which way a connection goes', () => {
  const report = (mine: string, theirs: string, chosen = true) => [
    { id: 'T', type: 'transport', ...(chosen ? { selectedCandidatePairId: 'P2' } : {}) },
    { id: 'P1', type: 'candidate-pair', localCandidateId: 'L0', remoteCandidateId: 'R0' },
    { id: 'P2', type: 'candidate-pair', localCandidateId: 'L', remoteCandidateId: 'R', selected: !chosen },
    { id: 'L0', type: 'local-candidate', candidateType: 'relay' },
    { id: 'R0', type: 'remote-candidate', candidateType: 'relay' },
    { id: 'L', type: 'local-candidate', candidateType: mine },
    { id: 'R', type: 'remote-candidate', candidateType: theirs },
  ];
  it('reads the pair in use only', () => {
    expect(wayOf(report('host', 'prflx'))).toBe('direct');
    expect(wayOf(report('relay', 'srflx'))).toBe('my-relay');
    expect(wayOf(report('srflx', 'relay'))).toBe('their-relay');
    expect(wayOf(report('srflx', 'relay', false))).toBe('their-relay'); // Firefox's way of marking it
    expect(wayOf([])).toBe('linked');
  });
});
