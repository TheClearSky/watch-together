import { describe, expect, it } from 'vitest';
import { HANDSHAKE_TIMEOUT_MS } from '@theclearsky/easy-peer-room';
import type { RoomStatus } from '@theclearsky/easy-peer-room';
import { endingWords, knockWords, QUIET_MS } from '../door';
import type { KnockFacts } from '../door';
import { roomTitle } from '../roomTitle';

const T0 = 1_000_000;
const knock = (after: number, extra: Partial<KnockFacts> = {}, waiting: object = {}) =>
  knockWords({ code: 'plucky-cedar-5059', invited: true, sent: true, offline: false, host: null, heardAt: null, left: false, known: false, now: T0 + after, waiting: { kind: 'waiting', since: T0, heard: 0, ...waiting }, ...extra });
const states = (words: ReturnType<typeof knock>) => words.steps.map((step) => step.state).join(' ');

describe('the steps of a knock', () => {
  it('"Knock sent" is ticked once there is something to send it on, not before', () => {
    expect(states(knock(5000, { sent: false }))).toBe('done now next next');
    expect(knock(5000, { sent: false }).steps[1].text).toBe('Sending your knock');
    expect(knock(0, { waiting: null }).phase).toBe('sending');
    expect(states(knock(5000))).toBe('done done now next');
    expect(knock(5000).steps[1].text).toBe('Knock sent');
  });
  it('time alone never moves it on', () => {
    for (const after of [0, QUIET_MS, 60_000, 600_000]) expect(states(knock(after)), String(after)).toBe('done done now next');
  });
  it('goes back a step when whoever had heard it leaves, and offers other ways at once', () => {
    const left = knock(5000, { heardAt: T0 + 3000, left: true });
    expect(states(left)).toBe('done done now next');
    expect(left.phase).toBe('quiet');
    expect(left.note).toContain('Whoever heard your knock can’t be reached any more.');
    expect(left.spoken).toBe('Whoever heard your knock can’t be reached any more.');
  });
  it('is heard when somebody in the room has answered, or the room itself has', () => {
    const heard = knock(8000, { heardAt: T0 + 7000 }, { heard: 1 });
    expect(states(heard)).toBe('done done done now');
    expect(heard.steps[2].text).toBe('Someone in the room has heard it');
    const answered = knock(8000, { host: 'Asha', heardAt: T0 + 7000 });
    expect(states(answered)).toBe('done done done now');
    expect(answered.steps[3].text).toBe('Waiting for Asha to let you in');
    expect(answered.spoken).toContain('Asha');
  });
  it('a room that was heard has people in it, also when others could not be reached', () => {
    expect(knock(90_000, { heardAt: T0 }, { heard: 1, unreachable: 2 }).phase).toBe('heard');
  });
  it('found, but no path: says so and what helps', () => {
    const words = knock(2000, {}, { unreachable: 1 });
    expect(words.phase).toBe('blocked');
    expect(states(words)).toBe('done done stuck next');
    expect(words.note).toMatch(/can’t connect directly.*same Wi-Fi/);
  });
  it('offline: the knock is not called sent, and nothing is counted as silence', () => {
    expect(knock(90_000, { offline: true, sent: false }).phase).toBe('offline');
    expect(knock(90_000, { offline: true }).phase).toBe('offline');
  });
  it('nobody answered is said of silence only, and not at once', () => {
    expect(knock(QUIET_MS - 1).phase).toBe('waiting');
    expect(knock(QUIET_MS).phase).toBe('quiet');
    // Until a minute has gone by that is still normal, and the words say so.
    expect(knock(QUIET_MS).note).toBe(knock(1000).note);
    expect(knock(60_000).note).toMatch(/^Still no answer/);
  });
  it('for a room I know the slip says that it is empty: the card does not repeat it', () => {
    const words = knock(70_000, { known: true });
    expect(words.note).not.toMatch(/answer|nobody/i);
    expect(words.spoken).toBe('');
  });
  it('heard, but no answer in the time there is: says it, and can be done again', () => {
    const heardAt = T0 + 5000;
    expect(knock(5000 + HANDSHAKE_TIMEOUT_MS - 1, { heardAt }, { heard: 1 }).phase).toBe('heard');
    expect(knock(5000 + HANDSHAKE_TIMEOUT_MS, { heardAt, host: 'Asha' }, { heard: 1 }).note).toMatch(/^Asha has not answered/);
  });
  it('the clock counts whole seconds from the knock', () => {
    expect(knock(23_900).seconds).toBe(23);
    expect(knock(-500).seconds).toBe(0);
    expect(knock(0, { waiting: null }).seconds).toBe(0);
  });
  it('a typed code was not an invitation', () => {
    expect(knock(0).steps[0]).toMatchObject({ text: 'Invite opened: room ', code: 'plucky-cedar-5059' });
    expect(knock(0, { invited: false }).steps[0].text).toBe('Going to room ');
  });
});

describe('a closed door', () => {
  const why = (status: RoomStatus, host: string | null = null, hostLeft = false) => endingWords({ status, host, hostLeft });
  it('says why', () => {
    expect(why({ kind: 'rejected', reason: 'banned' }).why).toBe('You were removed from that room.');
    expect(why({ kind: 'rejected', reason: 'timeout' }).why).toBe('Nobody let you in in time.');
    expect(why({ kind: 'rejected', reason: 'rejected' }).why).toBe('Your request to join was declined.');
    expect(why({ kind: 'rejected', reason: 'rejected' }, 'Asha', true).why).toBe('Asha left before anyone let you in.');
    expect(why({ kind: 'kicked' }).why).toBe('You were removed from the room.');
    expect(why({ kind: 'ended', by: 'm1' }, 'Asha').why).toBe('Asha ended the room.');
    expect(why({ kind: 'error', message: 'no keys' })).toMatchObject({ why: expect.stringMatching(/went wrong/), detail: 'no keys' });
  });
  it('offers to knock again only where that can help', () => {
    expect(why({ kind: 'rejected', reason: 'timeout' }).again).toBe('Knock again');
    expect(why({ kind: 'error', message: 'x' }).again).toBe('Try again');
    for (const status of [{ kind: 'rejected', reason: 'rejected' }, { kind: 'rejected', reason: 'banned' }, { kind: 'kicked' }, { kind: 'ended', by: 'm' }] as RoomStatus[]) expect(why(status).again).toBeNull();
  });
  it('always leaves a way on', () => {
    for (const status of [{ kind: 'rejected', reason: 'rejected' }, { kind: 'kicked' }, { kind: 'ended', by: 'm' }, { kind: 'error', message: '' }] as RoomStatus[]) expect(why(status).next).not.toBe('');
  });
});

it('prints a room code as a name', () => {
  expect(roomTitle('plucky-cedar-5059')).toBe('Plucky Cedar');
  expect(roomTitle('5059')).toBe('5059');
});
