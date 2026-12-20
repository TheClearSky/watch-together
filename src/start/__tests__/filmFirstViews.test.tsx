import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { EmptyStage, emptyStageWords } from '../../stage/EmptyStage';
import { FilmFirstLine, filmWords } from '../FilmFirstLine';
import type { FilmFailure, FilmFirstState, FilmOrigin, PickedFilm } from '../filmFirst';
import { isQuiet, QUIET_MS } from '../NobodyHere';
import { RoomCards } from '../RoomCards';

const film: PickedFilm = { tabId: 'opened:a', name: 'Lantern Walk.mkv', read: () => Promise.reject(new Error('not read here')) };
const failed = (why: FilmFailure, origin: FilmOrigin = 'start'): FilmFirstState => ({ step: 'failed', film, origin, why });
const none = () => {};

describe('what is said about a picked film', () => {
  it('nothing before and nothing after', () => {
    expect(filmWords({ step: 'idle' })).toBeNull();
    expect(filmWords({ step: 'shown', film, origin: 'start', streams: true })).toBeNull();
  });
  it('every failure says what happened and leaves a way on', () => {
    const all: FilmFailure[] = [{ kind: 'unplayable', soundOnly: false }, { kind: 'unplayable', soundOnly: true }, { kind: 'unreadable', message: 'gone' }, { kind: 'room', message: 'no keys' }, { kind: 'not-shown' }];
    for (const why of all) {
      const words = filmWords(failed(why))!;
      expect(words.tone, why.kind).toBe('alert');
      expect(words.text, why.kind).toContain('Lantern Walk');
      expect(words.ways.length, why.kind).toBeGreaterThan(0);
    }
  });
  it('an unplayable film made no room, and says so only where one would have been made', () => {
    const why: FilmFailure = { kind: 'unplayable', soundOnly: false };
    expect(filmWords(failed(why))!.text).toBe('This browser cannot play this file: Lantern Walk.mkv. Its video or audio codec is not supported. No room was made.');
    expect(filmWords(failed(why, 'room'))!.text).not.toContain('No room');
  });
  it('a room that failed gives its reason and keeps the film', () => {
    const words = filmWords(failed({ kind: 'room', message: 'no keys' }))!;
    expect(words.text).toBe('Couldn’t open the room: no keys. Lantern Walk is still here.');
    expect(words.ways).toEqual(['retry', 'alone']);
  });
  it('a slow step can be left', () => {
    for (const step of ['checking', 'opening'] as const) expect(filmWords({ step, film, origin: 'start', slow: true })!.ways).toContain('cancel');
  });
  it('is read out: a failure at once, the rest in its turn', () => {
    const html = (state: FilmFirstState) => renderToStaticMarkup(<FilmFirstLine words={filmWords(state)!} onWay={none} />);
    expect(html(failed({ kind: 'not-shown' }))).toContain('role="alert"');
    expect(html({ step: 'checking', film, origin: 'start', slow: false })).toContain('role="status"');
  });
});

describe('a room with no film on', () => {
  const facts = { owner: false, ownerName: 'Asha', sharers: [], mine: null };
  it('tells a guest who picks, and the owner what to do', () => {
    expect(emptyStageWords(facts).title).toBe('Asha hasn’t picked a film yet');
    expect(emptyStageWords({ ...facts, owner: true }).title).toBe('Nothing is on yet');
  });
  it('what is showing comes before who should pick', () => {
    expect(emptyStageWords({ ...facts, sharers: ['Ravi'] }).title).toBe('Ravi is showing a film');
    expect(emptyStageWords({ ...facts, sharers: ['Ravi', 'Meera'] }).title).toBe('2 films are showing');
    expect(emptyStageWords({ ...facts, sharers: ['Ravi'], mine: 'Paper Moon.mp4' })).toMatchObject({ kicker: 'Your film is still showing', title: 'Paper Moon' });
  });
  const page = (props: Partial<Parameters<typeof EmptyStage>[0]>) =>
    renderToStaticMarkup(<EmptyStage {...facts} shares={[]} onWatch={none} onBack={none} onPick={none} busy={false} film={null} invitation="[the invitation]" recent={null} {...props} />);
  it('only the owner’s button shows the film to the room', () => {
    expect(page({ owner: true })).toMatch(/data-wt="show-film"[^>]*>.*Pick a film to show the room/);
    expect(page({})).toMatch(/data-wt="pick-film"[^>]*>.*Open a film of your own/);
  });
  it('one gold button at most', () => {
    const share = { shareId: 's', title: 'Paper Moon.mp4', sharerName: 'Ravi', sharerSeed: 1 };
    for (const props of [{ owner: true }, {}, { owner: true, mine: 'a.mp4' }, { owner: true, shares: [share], sharers: ['Ravi'] }])
      expect(page(props).split('wt-btn--gold').length - 1).toBeLessThanOrEqual(1);
  });
  it('keeps the places the tutorials point at', () => {
    const html = page({ owner: true });
    expect(html).toContain('data-tour="ticket" data-state="in-room"');
    expect(html).toContain('[the invitation]');
  });
});

describe('recent rooms', () => {
  const now = Date.now();
  it('shows the last one, and the others behind a word', () => {
    const html = renderToStaticMarkup(<RoomCards rooms={[{ code: 'quiet-harbor-2210', seen: now }, { code: 'plucky-cedar-5059', seen: now - 1 }]} disabled={false} onRejoin={none} />);
    expect(html).toMatch(/quiet-harbor-2210.*today.*plucky-cedar-5059.*1 more/s);
  });
  it('a room is called empty only when nobody at all has answered for a while', () => {
    const waiting = (extra: object) => ({ kind: 'waiting' as const, since: 1000, heard: 0, ...extra });
    expect(isQuiet(waiting({}), 1000 + QUIET_MS - 1)).toBe(false);
    expect(isQuiet(waiting({}), 1000 + QUIET_MS)).toBe(true);
    expect(isQuiet(waiting({ heard: 1 }), 999_999)).toBe(false);
    expect(isQuiet(waiting({ unreachable: 1 }), 999_999)).toBe(false);
    expect(isQuiet({ kind: 'connecting' }, 999_999)).toBe(false);
  });
});
