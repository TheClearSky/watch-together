import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { chromeVisible, tapOnFilm } from '../chrome';
import { filmStatus } from '../filmStatus';
import type { FilmState } from '../filmStatus';
import { isDoubleTap, isTouchEcho, tapSide } from '../gestures';
import { playerKey } from '../keys';
import { cueLine, pictureRise, subtitleRise } from '../lift';
import { PlayerBar } from '../PlayerBar';
import type { PlayerBarProps } from '../PlayerBar';
import { popoverRoom } from '../popoverRoom';
import { missingTracksNote, speedReason, trackGroups } from '../settingsModel';
import type { TrackChoice } from '../settingsModel';
import { ShowControls } from '../ShowControls';
import { formatClock, formatTime } from '../time';

describe('the printed time', () => {
  it('is m:ss under an hour and h:mm:ss over it', () => {
    expect(formatTime(7.9)).toBe('0:07');
    expect(formatTime(6750)).toBe('1:52:30');
    expect(formatTime(Number.NaN)).toBe('--:--');
    expect(formatTime(-3)).toBe('0:00');
  });
  it('keeps the width of a long film from its first second', () => {
    expect(formatClock(0, 6750)).toBe('0:00:00');
    expect(formatClock(2472, 6750)).toBe('0:41:12');
    expect(formatClock(3700, 6750)).toBe('1:01:40');
    expect(formatClock(33, 90)).toBe('0:33');
    expect(formatClock(33, Number.NaN)).toBe('0:33');
    expect(formatClock(Number.NaN, 6750)).toBe('--:--');
  });
});

describe('when the chrome is up', () => {
  const idle = { awake: false, playing: true, menuOpen: false, kept: false, handed: false };
  it('hides only while playing with nobody needing it', () => {
    expect(chromeVisible(idle)).toBe(false);
    expect(chromeVisible({ ...idle, playing: false })).toBe(true);
    for (const reason of ['awake', 'menuOpen', 'kept', 'handed'] as const) expect(chromeVisible({ ...idle, [reason]: true }), reason).toBe(true);
  });
  it('a tap hides it only from a playing film', () => {
    expect(tapOnFilm({ visible: true, playing: true })).toBe('hide');
    expect(tapOnFilm({ visible: false, playing: true })).toBe('show');
    expect(tapOnFilm({ visible: true, playing: false })).toBe('show');
  });
});

describe('the keyboard', () => {
  it.each([
    [' ', { type: 'toggle' }],
    ['k', { type: 'toggle' }],
    ['j', { type: 'seek', by: -10 }],
    ['l', { type: 'seek', by: 10 }],
    ['ArrowLeft', { type: 'seek', by: -5 }],
    ['ArrowRight', { type: 'seek', by: 5 }],
    ['m', { type: 'mute' }],
    ['f', { type: 'fullscreen' }],
    ['Tab', null],
    ['K', null],
  ])('%j', (key, action) => {
    expect(playerKey({ key })).toEqual(action);
  });
  it('leaves the browser its shortcuts', () => {
    for (const mod of ['ctrlKey', 'metaKey', 'altKey']) expect(playerKey({ key: 'f', [mod]: true })).toBeNull();
  });
});

describe('touch', () => {
  it('two taps close in time and place are one double-tap', () => {
    expect(isDoubleTap(null, { at: 0, x: 0.5 })).toBe(false);
    expect(isDoubleTap({ at: 1000, x: 0.8 }, { at: 1200, x: 0.85 })).toBe(true);
    expect(isDoubleTap({ at: 1000, x: 0.8 }, { at: 1280, x: 0.85 })).toBe(false);
    expect(isDoubleTap({ at: 1000, x: 0.2 }, { at: 1100, x: 0.8 })).toBe(false);
  });
  it('thirds', () => {
    expect([0.1, 0.5, 0.9].map(tapSide)).toEqual(['left', 'center', 'right']);
  });
  it('mouse events right after a touch are its echo', () => {
    expect(isTouchEcho(1500, 1000)).toBe(true);
    expect(isTouchEcho(1800, 1000)).toBe(false);
    expect(isTouchEcho(0, -Infinity)).toBe(false);
  });
});

describe('what stands over the film', () => {
  const ready: FilmState = {
    active: true, stream: false, failed: false, opening: false, hasSource: true, loaded: true, buffering: false, playing: false, needsTap: false, remote: false,
  };
  it('a ready, paused film offers to start; a playing one is left alone', () => {
    expect(filmStatus(ready)).toEqual({ kind: 'start' });
    expect(filmStatus({ ...ready, playing: true })).toBeNull();
    expect(filmStatus({ ...ready, active: false })).toBeNull();
  });
  it('opening, then loading, then seeking', () => {
    expect(filmStatus({ ...ready, opening: true, hasSource: false, loaded: false })).toEqual({ kind: 'loading', text: 'Opening video…' });
    expect(filmStatus({ ...ready, loaded: false })).toEqual({ kind: 'loading', text: 'Loading video…' });
    expect(filmStatus({ ...ready, buffering: true })).toEqual({ kind: 'waiting', text: 'Seeking…' });
  });
  it('a stream buffers, and asks for a tap only when the browser refused to start it', () => {
    const stream = { ...ready, stream: true };
    expect(filmStatus({ ...stream, buffering: true })).toEqual({ kind: 'waiting', text: 'Buffering…' });
    expect(filmStatus({ ...stream, loaded: false })).toBeNull();
    expect(filmStatus(stream)).toBeNull();
    expect(filmStatus({ ...stream, needsTap: true })).toEqual({ kind: 'start' });
  });
  it('an error stands alone, and the remote starts the film elsewhere', () => {
    expect(filmStatus({ ...ready, failed: true, buffering: true })).toBeNull();
    expect(filmStatus({ ...ready, remote: true })).toBeNull();
  });
});

describe('subtitles rise', () => {
  it('clear of the bar while it shows, or as far as the shell says', () => {
    expect(subtitleRise(undefined, { visible: true, height: 56 })).toBe(56);
    expect(subtitleRise(undefined, { visible: false, height: 56 })).toBe(0);
    expect(subtitleRise(168, { visible: false, height: 56 })).toBe(168);
    expect(subtitleRise(0, { visible: true, height: 56 })).toBe(0);
    expect(subtitleRise(-5, { visible: true, height: 56 })).toBe(0);
  });
  it('a letterbox bar already clears part of the way', () => {
    expect(pictureRise(56, 800, { top: 0, height: 800 })).toBe(56);
    expect(pictureRise(56, 800, { top: 16, height: 768 })).toBe(40);
    expect(pictureRise(56, 800, { top: 100, height: 600 })).toBe(0);
    expect(pictureRise(0, 800, { top: 0, height: 800 })).toBe(0);
  });
  it('by whole lines where the box cannot move', () => {
    expect(cueLine(0, 800, 'one')).toBe('auto');
    expect(cueLine(56, 800, 'one')).toBe(-3);
    expect(cueLine(56, 800, 'one\ntwo')).toBe(-4);
    expect(cueLine(56, 0, 'one')).toBe('auto');
  });
});

describe('the settings', () => {
  const theirs: TrackChoice = { id: 'remote:2', label: 'English', from: 'sharer' };
  const mine: TrackChoice = { id: 'loaded:a', label: 'a.srt', from: 'mine' };
  it('say whose subtitles they are only while watching someone else’s film', () => {
    expect(trackGroups([mine], null)).toEqual([{ heading: null, tracks: [mine] }]);
    expect(trackGroups([mine, theirs], 'Asha')).toEqual([
      { heading: 'From Asha’s file', tracks: [theirs] },
      { heading: 'Mine', tracks: [mine] },
    ]);
    expect(trackGroups([theirs], 'Asha')).toHaveLength(1);
    expect(trackGroups([], 'Asha')).toEqual([]);
  });
  it('say why the speed is fixed', () => {
    expect(speedReason({ locked: false, stream: false, sharer: null })).toBeNull();
    expect(speedReason({ locked: true, stream: true, sharer: 'Asha' })).toBe('Asha sets the speed.');
    expect(speedReason({ locked: true, stream: false, sharer: 'the sharer' })).toBe('The sharer sets the speed.');
    expect(speedReason({ locked: false, stream: true, sharer: 'Asha' })).toBe('A live stream runs at Asha’s speed.');
  });
  it('explain a stream without subtitles', () => {
    expect(missingTracksNote({ tracks: 0, stream: true, sharer: 'Asha' })).toMatch(/inside Asha’s file/);
    expect(missingTracksNote({ tracks: 1, stream: true, sharer: 'Asha' })).toBeNull();
    expect(missingTracksNote({ tracks: 0, stream: false, sharer: null })).toBeNull();
  });
  it('fit above the bar', () => {
    expect(popoverRoom(800, 56)).toBe(712);
    expect(popoverRoom(160, 62)).toBe(120);
  });
  it('fit under the bar where there is more room', () => {
    expect(popoverRoom(568, 388, 62)).toBe(294);
    expect(popoverRoom(800, 56, 56)).toBe(712);
  });
});

describe('the bar', () => {
  const noop = () => {};
  const bar: PlayerBarProps = {
    barRef: null, visible: true, fullscreen: false, time: 2472, duration: 6750, playing: false, lockedBy: null, live: false, volume: 0.7, muted: false,
    subtitlesOn: null, settingsRef: null, settingsProps: {}, onWake: noop, onSeek: noop, onSeekBy: noop, onToggle: noop, onVolume: noop, onSubtitles: noop, onSettings: noop, onFullscreen: noop,
  };
  const names = (html: string) => [...html.matchAll(/aria-label="([^"]+)"/g)].map((match) => match[1]);

  it('mine: every control by its name', () => {
    expect(names(renderToStaticMarkup(<PlayerBar {...bar} onNext={noop} subtitlesOn />))).toEqual([
      'Seek', 'Play', 'Back 10 seconds', 'Forward 10 seconds', 'Subtitles', 'Mute', 'Volume (yours only)', 'Settings', 'Next file', 'Fullscreen',
    ]);
  });
  it('someone else’s: a lock that says who drives and whether it plays, and no way to seek', () => {
    const html = renderToStaticMarkup(<PlayerBar {...bar} lockedBy='Asha' live playing />);
    expect(names(html)).toEqual(['Seek', 'Mute', 'Volume (yours only)', 'Settings', 'Fullscreen']);
    expect(html).toContain('Asha controls playback. Playing.');
    expect(html).toContain('LIVE');
    expect(html).toMatch(/<input[^>]*data-wt="seek"[^>]*disabled/);
  });
  it('the shell’s slots stand before my controls and at the far end', () => {
    const html = renderToStaticMarkup(<PlayerBar {...bar} slots={{ left: <b>LEFT</b>, right: <b>RIGHT</b> }} />);
    const order = ['0:41:12', 'LEFT', '"Mute"', '"Fullscreen"', 'RIGHT'].map((text) => html.indexOf(text));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(Math.min(...order)).toBeGreaterThan(0);
  });
  it('printed time and length', () => {
    const text = renderToStaticMarkup(<PlayerBar {...bar} />).replace(/<[^>]+>/g, '');
    expect(text).toContain('0:41:12 / 1:52:30');
  });
});

describe('showing the film to the room', () => {
  const html = (viewers: number | null, why: string | null = null) => renderToStaticMarkup(<ShowControls viewers={viewers} why={why} onShow={() => {}} onStop={() => {}} />);
  const text = (...args: Parameters<typeof html>) => html(...args).replace(/<[^>]+>/g, '');
  it('says who is on the stream', () => {
    expect(text(null)).toBe('Show to the room');
    expect(text(0)).toBe('Showing · nobody yetStop showing…');
    expect(text(2)).toBe('Showing · 2 on streamStop showing…');
  });
  it('is off with its reason in words when I may not', () => {
    expect(text(null, 'Asha has not let you show films here.')).toContain('Asha has not let you show films here.');
    expect(html(null, 'Asha has not let you show films here.')).toContain('aria-disabled="true"');
    expect(html(null)).not.toContain('aria-disabled');
  });
});
