import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ChatThread } from '../ChatThread';
import { after, atEnd } from '../follow';
import { keyboardOf } from '../keyboard';
import { clockTime, saneTime } from '../model';
import type { ChatDesk, ChatLine, ChatSnapshot, Message } from '../model';

const message = (id: string, patch: Partial<Message> = {}): Message => ({ id, from: 'asha', name: 'Asha', text: 'no way, the lanterns are about to go up', at: 0, mine: false, ...patch });

function drawn(patch: Partial<ChatSnapshot>, draft = ''): string {
  const snapshot: ChatSnapshot = { lines: [], unread: 0, connected: true, earlierGone: false, ...patch };
  const chat: ChatDesk = { subscribe: () => () => {}, getSnapshot: () => snapshot, send: () => true, look: () => {}, draft };
  return renderToStaticMarkup(<ChatThread chat={chat} ground='paper' onShow />);
}

describe('the chat on paper', () => {
  it('prints who, when and what; a link stays text', () => {
    const html = drawn({ lines: [message('a', { text: 'see https://example.net/<b>' })] });
    expect(html).toContain('>Asha</span>');
    expect(html).toContain(clockTime(0));
    expect(html).toContain('see https://example.net/&lt;b&gt;');
    expect(html).not.toContain('<a ');
  });
  it('the new holder of the remote is printed like everywhere else', () => {
    const html = drawn({ lines: [{ id: 'n1', news: { what: 'remote', from: 'Dev', to: 'Asha' } }] });
    expect(html).toContain('Dev gave <span class="wt-rm');
    expect(html).toContain(' the remote');
  });
  it('is a polite log that reads only what is added', () => {
    expect(drawn({})).toMatch(/role="log"[^>]*aria-live="polite"[^>]*aria-relevant="additions"/);
  });
  it('says what it does not have', () => {
    expect(drawn({ earlierGone: true, lines: [message('a')] })).toContain('Earlier messages aren’t kept');
    expect(drawn({ lines: [message('a')] })).not.toContain('aren’t kept');
    expect(drawn({})).toContain('Nobody has written yet');
  });
  it('says when a message is not out, and when nothing can go out', () => {
    expect(drawn({ lines: [message('a', { mine: true, unsent: true })] })).toContain('Not sent yet');
    expect(drawn({ lines: [message('a', { mine: true })] })).not.toContain('Not sent yet');
    expect(drawn({ connected: false })).toContain('Not connected right now');
    expect(drawn({})).not.toContain('Not connected');
  });
  it('has kept what was being written', () => {
    expect(drawn({}, 'half a sent')).toContain('value="half a sent"');
  });
});

describe('times', () => {
  it('a sender’s clock that is wrong does not print the future, or last year', () => {
    const now = 1_800_000_000_000;
    expect(saneTime(now - 60_000, now)).toBe(now - 60_000);
    expect(saneTime(now + 60_000, now)).toBe(now);
    expect(saneTime(-1e300, now)).toBe(now);
    expect(saneTime(1e300, now)).toBe(now);
  });
  it('are hours and minutes', () => {
    expect(clockTime(new Date(2026, 0, 1, 21, 8).getTime(), 'en-US')).toMatch(/^9:08\sPM$/);
  });
});

describe('staying at the end', () => {
  it('a few pixels off is still the end', () => {
    expect(atEnd({ scrollTop: 590, clientHeight: 400, scrollHeight: 1000 })).toBe(true);
    expect(atEnd({ scrollTop: 500, clientHeight: 400, scrollHeight: 1000 })).toBe(false);
  });
  it('what came since the last look', () => {
    const lines: ChatLine[] = [message('a'), message('b'), message('c')];
    expect(after(lines, 'a').map((line) => line.id)).toEqual(['b', 'c']);
    expect(after(lines, 'c')).toEqual([]);
    expect(after(lines, 'gone')).toEqual([]);
  });
});

describe('a phone’s keyboard', () => {
  it('is up when a field has the focus and much of the page is covered', () => {
    expect(keyboardOf({ typing: true, height: 500, tallest: 844 })).toBe('up');
    expect(keyboardOf({ typing: true, height: 170, tallest: 390 })).toBe('low');
  });
  it('a browser bar is no keyboard, and without a field there is none', () => {
    expect(keyboardOf({ typing: true, height: 750, tallest: 844 })).toBe('down');
    expect(keyboardOf({ typing: false, height: 500, tallest: 844 })).toBe('down');
  });
});
