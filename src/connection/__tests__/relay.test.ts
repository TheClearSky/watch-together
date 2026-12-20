import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRelaySettings, validateRelay } from '@theclearsky/easy-peer-room';
import type { RelaySetting } from '@theclearsky/easy-peer-room';
import { createRelayForm } from '../relayDraft';
import { addressProblem, checkWords, printable, relayProblems } from '../relayModel';
import { createRelayUse } from '../relayUse';
import { clearDebugLog, debugLog, dumpDebugLog, hideFromLog } from '../../debuglog/log';

const GOOD: RelaySetting = { url: 'turns:relay.example.net:443', username: 'asha', credential: 'open-sesame' };

function setup(saved: RelaySetting | null = null, keeps = true) {
  const store = new Map<string, unknown>(saved ? [['relay', saved]] : []);
  const settings = createRelaySettings({ read: (key) => store.get(key) ?? null, write: (key, value) => void (keeps && store.set(key, value)) });
  const answers: ((result: { ok: boolean; detail: string }) => void)[] = [];
  const check = vi.fn(() => new Promise<{ ok: boolean; detail: string }>((resolve) => answers.push(resolve)));
  const form = createRelayForm({ settings, check });
  const type = (setting: Partial<RelaySetting>) => (Object.keys(setting) as (keyof RelaySetting)[]).forEach((field) => form.edit(field, setting[field]!));
  return { store, settings, form, check, answers, type };
}

describe('a relay server’s fields', () => {
  it('takes every address the browser takes', () => {
    for (const url of ['turn:relay.example.com', 'TURN:relay.example.com:3478', 'turns:relay.example.com:443?transport=tcp', 'turn:10.0.0.1:3478?transport=udp', 'turn:[2001:db8::1]:3478', 'turn:a.example:1 turns:a.example:443', 'turn:a.example:1,turns:a.example:443']) {
      expect(addressProblem(url), url).toBeNull();
      expect(validateRelay({ ...GOOD, url }), url).toBeNull();
    }
  });
  it('says what is wrong with the others', () => {
    expect(addressProblem(' ')).toBe('Add the relay server’s address.');
    expect(addressProblem('relay.example.com')).toContain('starts with turn: or turns:');
    expect(addressProblem('turn://relay.example.com')).toContain('Leave the // out');
    expect(addressProblem('turn:me:pw@relay.example.com')).toContain('their own fields');
    for (const url of ['turn:', 'turn:relay.example.com:99999', 'turn:relay.example.com:', 'turn:relay.example.com/x', 'turn:ok.example bad']) expect(addressProblem(url), url).not.toBeNull();
    expect(Object.keys(relayProblems({ url: GOOD.url, username: '', credential: '' }))).toEqual(['username', 'credential']);
  });
  it('never prints what stands before an @', () => {
    expect(printable('turn:me:pw@relay.example.com:3478 turns:b.example')).toBe('turn:relay.example.com:3478, turns:b.example');
  });
  it('puts the browser’s error numbers into words', () => {
    expect(checkWords({ ok: true, detail: 'The relay works from this network.' }).text).toBe('Relay answered');
    expect(checkWords({ ok: false, detail: 'The relay refused: 401 Unauthorized' }).text).toContain('username or the password');
    expect(checkWords({ ok: false, detail: 'The relay refused: 701 TURN host lookup received error.' }).text).toBe('No answer from the relay');
    expect(checkWords({ ok: false, detail: 'The relay refused: 486 Allocation Quota Reached' })).toEqual({ text: 'The relay refused', detail: '486 Allocation Quota Reached' });
    expect(checkWords({ ok: false, detail: 'The relay did not answer.' }).text).toBe('No answer from the relay');
    expect(checkWords({ ok: false, detail: 'boom' })).toEqual({ text: 'The check did not work', detail: 'boom' });
  });
});

describe('the relay form', () => {
  it('complains about a field only once somebody has left it, or pressed', () => {
    const { form, type } = setup();
    form.leave('url');
    expect(form.getSnapshot().problems).toEqual({});
    type({ url: 'relay' });
    expect(form.getSnapshot().problems).toEqual({});
    form.leave('url');
    expect(Object.keys(form.getSnapshot().problems)).toEqual(['url']);
    type({ url: GOOD.url });
    expect(form.save()).toBe('username');
    expect(Object.keys(form.getSnapshot().problems)).toEqual(['username', 'credential']);
  });
  it('writes nothing until Save, in the format of before', () => {
    const { form, type, store } = setup();
    type({ ...GOOD, url: ` ${GOOD.url} ` });
    expect(form.getSnapshot().dirty).toBe(true);
    expect(store.size).toBe(0);
    expect(form.save()).toBeNull();
    expect(store.get('relay')).toEqual(GOOD);
    expect(form.getSnapshot()).toMatchObject({ dirty: false, done: 'saved', saved: GOOD });
  });
  it('says so when the browser keeps nothing', () => {
    const { form, type } = setup(null, false);
    type(GOOD);
    form.save();
    expect(form.getSnapshot()).toMatchObject({ done: 'not-kept', dirty: true });
  });
  it('undoes, removes and puts back', () => {
    const { form, type, settings } = setup(GOOD);
    type({ username: 'ravi' });
    form.undo();
    expect(form.getSnapshot()).toMatchObject({ draft: GOOD, dirty: false });
    form.remove();
    expect(settings.savedRelay()).toBeNull();
    expect(form.getSnapshot()).toMatchObject({ draft: { url: '' }, dirty: false, done: 'removed', problems: {} });
    form.putBack();
    expect(settings.savedRelay()).toEqual(GOOD);
  });
  it('asks nobody before a check is asked for, and drops an answer that came too late', async () => {
    const { form, type, check, answers } = setup(GOOD);
    expect(check).not.toHaveBeenCalled();
    const first = form.check();
    expect(form.getSnapshot().check.kind).toBe('busy');
    type({ credential: 'other' });
    expect(form.getSnapshot().check.kind).toBe('idle');
    answers[0]({ ok: true, detail: '' });
    await first;
    expect(form.getSnapshot().check.kind).toBe('idle');
    const second = form.check();
    answers[1]({ ok: false, detail: 'The relay refused: 401 Unauthorized' });
    await second;
    expect(form.getSnapshot().check).toMatchObject({ kind: 'bad', detail: '401 Unauthorized' });
  });
  it('does not check what cannot work', async () => {
    const { form, type, check } = setup();
    type({ url: GOOD.url });
    expect(await form.check()).toBe('username');
    expect(check).not.toHaveBeenCalled();
  });
  it('takes over what another window saved, but never over something typed', () => {
    const { form, type, settings } = setup();
    settings.saveRelay(GOOD);
    form.refresh();
    expect(form.getSnapshot().draft).toEqual(GOOD);
    type({ username: 'ravi' });
    settings.saveRelay(null);
    form.refresh();
    expect(form.getSnapshot()).toMatchObject({ saved: null, dirty: true, draft: { username: 'ravi' } });
  });
});

describe('the relay server a room uses', () => {
  it('is the one saved when the connections were made', () => {
    const { settings } = setup(GOOD);
    const use = createRelayUse(settings);
    expect(use.getSnapshot()).toBeNull();
    expect(use.servers()).toEqual([{ urls: [GOOD.url], username: GOOD.username, credential: GOOD.credential }]);
    expect(use.getSnapshot()).toEqual(GOOD);
    settings.saveRelay(null);
    expect(use.getSnapshot()).toEqual(GOOD);
    expect(use.servers()).toEqual([]);
    expect(use.getSnapshot()).toBeNull();
  });
});

describe('the debug log', () => {
  afterEach(clearDebugLog);
  it('never reads a hidden word out, however it was written', () => {
    const password = 'p"w\\ ü%1';
    const stop = hideFromLog(() => ['asha-relay', password, '', 'ab']);
    debugLog('console', 'error', { username: 'asha-relay', credential: password });
    debugLog('console', 'error', `turn:asha-relay:${encodeURIComponent(password)}@relay about ab`);
    const text = dumpDebugLog();
    expect(text).not.toContain('asha-relay');
    expect(text).not.toContain(password);
    expect(text).not.toContain(JSON.stringify(password).slice(1, -1));
    expect(text).not.toContain(encodeURIComponent(password));
    expect(text).toContain('about ab');
    stop();
    expect(dumpDebugLog()).toContain('asha-relay');
  });
});
