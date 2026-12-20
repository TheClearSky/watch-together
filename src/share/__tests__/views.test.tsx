import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PositionCard, Position } from '../PositionCard';
import { SourceSwitch } from '../SourceSwitch';
import { WaitingBlock } from '../WaitingBlock';
import { endingWords, noteWords, streamWait } from '../watchWords';

const text = (html: string) => html.replace(/<[^>]+>/g, '');
const noop = () => {};
const trying = streamWait({ name: 'Asha', lost: false, streamable: true, canStream: false, link: null, seconds: 14 });
const block = { wait: trying, seconds: 14, found: null, checking: false, onPlayMine: noop, onAgain: null };

describe('the card in the place of the picture', () => {
  it('says whose film it is, where it is and whether it runs', () => {
    const html = renderToStaticMarkup(
      <PositionCard kicker='Asha is showing' film='Spirited Evening.mp4'>
        <Position label='Their position' time={2472} duration={6750} state='Playing' />
      </PositionCard>,
    );
    expect(text(html)).toBe('Asha is showingSpirited EveningTheir position0:41:12of 1:52:30Playing');
  });
  it('without a length it prints no length', () => {
    expect(text(renderToStaticMarkup(<Position label='Their position' time={72} duration={null} />))).toBe('Their position1:12');
  });
});

describe('the wait', () => {
  it('offers the copy that was found, by name and size', () => {
    const file = { name: 'Spirited Evening.mp4', size: 1.4e9 } as File;
    const html = text(renderToStaticMarkup(<WaitingBlock {...block} found={{ file, inLibrary: true }} />));
    expect(html).toContain('Trying to connect to Asha · 0:14 · mobile data can take a minute');
    expect(html).toContain('Found in your library: Spirited Evening.mp4 · 1.4 GB');
    expect(html).toMatch(/Play my own copyKeep waiting$/);
  });
  it('without one says what happens by itself, and lets me pick a file', () => {
    const html = text(renderToStaticMarkup(<WaitingBlock {...block} onAgain={noop} />));
    expect(html).toContain('The film starts by itself once you are connected.');
    expect(html).toMatch(/Pick my copy…Keep waitingTry again$/);
  });
  it('does not offer to wait for what will not come', () => {
    const wait = streamWait({ name: 'Asha', lost: false, streamable: false, canStream: false, link: null, seconds: 3 });
    const html = renderToStaticMarkup(<WaitingBlock {...block} wait={wait} />);
    expect(html).not.toContain('keep-waiting');
    expect(html).not.toContain('data-wt="trying"');
    expect(text(html)).not.toContain('0:14');
  });
  it('the running seconds are not read out', () => {
    expect(renderToStaticMarkup(<WaitingBlock {...block} />)).toMatch(/<span role="status">Trying to connect to Asha<\/span><span aria-hidden="true">/);
  });
});

describe('where the film comes from', () => {
  const props = { from: 'stream', streamOff: false, streamNote: null, onReconnect: null, onStream: noop, onCopy: noop } as const;
  it('is a choice of two, by the name the tutorials point at', () => {
    const html = renderToStaticMarkup(<SourceSwitch {...props} />);
    expect(html).toContain('role="radiogroup" aria-label="Source"');
    expect(html.match(/role="radio"/g)).toHaveLength(2);
    expect(html).toMatch(/data-wt="source-stream" aria-checked="true"/);
    expect(text(html)).toBe('Watching fromTheir streamMy own copy');
  });
  it('a stream that is waited for is off, and says so in words', () => {
    const html = renderToStaticMarkup(<SourceSwitch {...props} streamOff streamNote='trying' />);
    expect(text(html)).toContain('Their stream (trying)');
    expect(html).toMatch(/data-wt="source-stream" aria-checked="true" disabled=""/);
  });
});

describe('what is said about it', () => {
  it('for every way a film goes away', () => {
    expect((['stopped', 'left', 'lost', 'gone'] as const).map((how) => endingWords(how, 'Asha'))).toEqual([
      'Asha stopped showing it.',
      'Asha left the room.',
      'Contact with Asha was lost. If they come back, it goes on here.',
      'It is not shown any more.',
    ]);
  });
  it('for a file of mine', () => {
    const film = { name: 'Asha', title: 'Spirited Evening.mp4' };
    expect(noteWords({ kind: 'checking', file: 'a.mp4' }, film).strong).toBe('Checking a.mp4…');
    expect(noteWords({ kind: 'different', file: 'a.mp4' }, film)).toMatchObject({ strong: 'a.mp4 is not the same file as Spirited Evening.mp4.', bad: true });
    expect(noteWords({ kind: 'unreadable', file: 'a.mp4', why: 'NotReadableError' }, film)).toMatchObject({ strong: 'Couldn’t read a.mp4.', text: 'NotReadableError', bad: true });
    expect(noteWords({ kind: 'switched', to: 'Lantern Walk.mkv' }, film).strong).toBe('Asha switched to Lantern Walk.mkv');
  });
});
