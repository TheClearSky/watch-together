import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { closedText } from '../../join/ClosedCard';
import { knockText } from '../../join/KnockingCard';
import { roomTitle } from '../../join/roomTitle';
import { ActionRow } from '../ActionRow';
import { doorView } from '../doorView';
import { filmLabel } from '../filmLabel';
import { RecentFilms } from '../RecentFilms';
import type { DoorAction } from '../useDoorAction';

describe('doorView', () => {
  const view = (room: Parameters<typeof doorView>[0]['room'], extra: Partial<Parameters<typeof doorView>[0]> = {}) =>
    doorView({ room, invited: false, opening: false, ...extra });

  it('shows the start card, or the invitation, while idle', () => {
    expect(view('idle')).toBe('start');
    expect(view('idle', { invited: true })).toBe('invited');
  });
  it('keeps the start card while my own room opens, and knocks otherwise', () => {
    expect(view('connecting', { opening: true })).toBe('start');
    expect(view('connecting')).toBe('knocking');
    expect(view('waiting')).toBe('knocking');
  });
  it('has a card for every way a room can close', () => {
    for (const room of ['rejected', 'kicked', 'ended', 'error'] as const) expect(view(room), room).toBe('closed');
  });
  it('a failure beats the pending start, so the reason is read', () => {
    expect(view('error', { opening: true })).toBe('closed');
    // (in a room the stage takes over; the card stays only for the moment in between)
    expect(view('in-room', { opening: true })).toBe('start');
  });
});

describe('the words at the door', () => {
  it('says why the door is closed', () => {
    expect(closedText({ kind: 'rejected', reason: 'banned' })).toBe('You were removed from that room.');
    expect(closedText({ kind: 'rejected', reason: 'timeout' })).toBe('Nobody let you in in time.');
    expect(closedText({ kind: 'rejected', reason: 'rejected' })).toBe('Your request to join was declined.');
    expect(closedText({ kind: 'kicked' })).toBe('You were removed from the room.');
    expect(closedText({ kind: 'ended', by: 'm1' })).toBe('The owner ended the room.');
    expect(closedText({ kind: 'error', message: 'x' })).toMatch(/went wrong/);
  });
  it('says how the knock is going', () => {
    const knock = (extra: object) => ({ kind: 'waiting' as const, since: 1000, heard: 0, ...extra });
    expect(knockText(null, 0)).toBe('Looking for the room…');
    expect(knockText(knock({}), 16_000)).toBe('Looking for the room…');
    expect(knockText(knock({}), 16_001)).toMatch(/^Nobody from this room is online yet/);
    expect(knockText(knock({ unreachable: 1 }), 2000)).toMatch(/can’t connect directly/);
    expect(knockText(knock({ heard: 1, unreachable: 1 }), 90_000)).toMatch(/^Someone’s there/);
  });
  it('prints a room code as a name', () => {
    expect(roomTitle('plucky-cedar-5059')).toBe('Plucky Cedar');
    expect(roomTitle('5059')).toBe('5059');
  });
});

describe('filmLabel', () => {
  it('splits the container off the title', () => {
    expect(filmLabel('Lantern Walk.mkv')).toEqual({ title: 'Lantern Walk', format: 'MKV' });
    expect(filmLabel('ep.01.final.MP4')).toEqual({ title: 'ep.01.final', format: 'MP4' });
    expect(filmLabel('no extension')).toEqual({ title: 'no extension', format: null });
    expect(filmLabel('Vol. 2')).toEqual({ title: 'Vol. 2', format: null });
  });
});

describe('RecentFilms', () => {
  const none = () => {};
  it('draws nothing it has no data for', () => {
    expect(renderToStaticMarkup(<RecentFilms films={[]} title="Recently watched" onOpen={none} />)).toBe('');
    const html = renderToStaticMarkup(<RecentFilms films={[{ id: 'a', name: 'Paper Moon.mp4', detail: '' }]} title="Recently watched" onOpen={none} />);
    expect(html).toContain('Paper Moon');
    expect(html).toContain('MP4');
    expect(html).not.toContain('st-mini-k');
    expect(html).not.toContain('<img');
  });
  it('offers a folder before the first film, where the browser can', () => {
    expect(renderToStaticMarkup(<RecentFilms films={[]} title="Recently watched" onOpen={none} onLinkFolder={none} />)).toContain('data-wt="link-folder"');
  });
});

describe('ActionRow', () => {
  const idle: DoorAction = { pending: null, failure: null, run: () => {} };
  const none = () => {};
  const row = (props: Partial<Parameters<typeof ActionRow>[0]> = {}) =>
    renderToStaticMarkup(
      <ActionRow ready canStart filmComing={false} action={idle} onPickFilm={none} onStartWithoutFilm={none} onWatchAlone={none} onJoin={none} onHowItWorks={none} {...props} />,
    );
  const button = (html: string, hook: string) => new RegExp(`<button[^>]*data-wt="${hook}"[^>]*>.*?</button>`).exec(html)?.[0] ?? '';

  it('says what it is waiting for, on the button', () => {
    expect(button(row(), 'start')).toContain('Start without a film');
    expect(button(row({ ready: false }), 'start')).toMatch(/disabled.*Getting ready…/);
    expect(button(row({ action: { ...idle, pending: 'create' } }), 'start')).toMatch(/disabled.*Starting…/);
    expect(button(row({ action: { ...idle, pending: 'join' } }), 'join-submit')).toMatch(/disabled.*Joining…/);
  });
  it('a film can be picked before the room session is ready', () => {
    expect(button(row({ ready: false }), 'pick-film')).not.toContain('disabled');
  });
  it('names the action that failed', () => {
    expect(row({ action: { ...idle, failure: { kind: 'create', message: 'no' } } })).toContain('Couldn’t start the room: no');
    expect(row({ action: { ...idle, failure: { kind: 'join', message: 'no' } } })).toContain('Couldn’t join: no');
  });
  it('keeps every place the tutorials point at', () => {
    const html = row();
    for (const tour of ['open-file', 'start-room', 'join-code', 'join-submit']) expect(html).toContain(`data-tour="${tour}"`);
  });
});
