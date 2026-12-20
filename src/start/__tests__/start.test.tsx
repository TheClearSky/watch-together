import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ActionRow } from '../ActionRow';
import { doorView } from '../doorView';
import { IDLE } from '../filmFirst';
import { filmLabel } from '../filmLabel';
import { RecentFilms } from '../RecentFilms';
import { StartPage } from '../StartPage';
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

describe('StartPage', () => {
  const none = () => {};
  const nothing = async () => {};
  const page = (props: Partial<Parameters<typeof StartPage>[0]>) =>
    renderToStaticMarkup(
      <StartPage
        session={null}
        snapshot={null}
        inviteCode={null}
        knockedAt={null}
        onDismissInvite={none}
        onPickFilm={none}
        film={IDLE}
        onFilmWay={none}
        onWatchAlone={none}
        onStartRoom={nothing}
        onJoin={nothing}
        onOpenConnection={none}
        recentRooms={[]}
        onForgetRoom={none}
        recent={[]}
        onOpenRecent={none}
        onLinkFolder={none}
        canLinkFolders={false}
        {...props}
      />,
    );
  it('heads the recent films and rooms only when there are some', () => {
    expect(page({})).not.toContain('Tap to show it tonight');
    expect(page({ canLinkFolders: true })).not.toContain('Tap to show it tonight');
    expect(page({ recent: [{ id: 'a', name: 'Paper Moon.mp4', detail: '' }] })).toContain('Tap to show it tonight');
    expect(page({ recentRooms: [{ code: 'quiet-harbor-2210', seen: 1 }] })).toContain('Tap to show it tonight');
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
