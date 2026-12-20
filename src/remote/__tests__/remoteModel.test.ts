import { describe, expect, it, vi } from 'vitest';
import type { RemoteFacts } from '../remoteModel';
import { cameBack, givenLine, remoteButton, remoteLine, remoteWhy } from '../remoteModel';

const acts = { ask: vi.fn(), cancel: vi.fn(), forget: vi.fn() };
const facts = (given: Partial<RemoteFacts> = {}): RemoteFacts => ({ shareId: 's', sharer: 'Dev', lost: false, holder: null, mine: false, askedAt: null, end: null, ...given });
const words = (given: Partial<RemoteFacts>) => {
  const line = remoteLine(facts(given), acts);
  return line && [[line.strong, line.text].filter(Boolean).join(' '), ...line.actions.map(({ label }) => label)].join(' | ');
};
const ended = (why: NonNullable<RemoteFacts['end']>['why'], more: Partial<RemoteFacts> = {}) => words({ end: { why, at: 5 }, ...more });

describe('where I stand with the remote', () => {
  it('every state in words, with what can be done about it', () => {
    expect(words({})).toBeNull();
    expect(words({ askedAt: 1 })).toBe('Asked for the remote… | Cancel');
    expect(words({ mine: true })).toBe('You have the remote · Dev can take it back');
    expect(words({ mine: true, lost: true })).toBe('You have the remote · Waiting for Dev to come back');
    expect(ended('refused')).toBe('Dev said no. | Ask again');
    expect(ended('unanswered')).toBe('No answer from Dev. | Ask again');
    expect(ended('unreachable')).toBe('Can’t reach Dev right now. | Ask again');
    expect(ended('returned')).toBe('The remote is back with Dev. | Ask again');
    expect(ended('lost')).toBe('Lost contact with Dev. | Ask again');
  });
  it('nothing to press where a press would do nothing', () => {
    expect(ended('lost', { lost: true })).toBe('Lost contact with Dev. Ask again when they’re back.');
    expect(ended('refused', { holder: 'Asha' })).toBe('Dev gave it to Asha.');
    expect(ended('returned', { holder: 'Asha' })).toBe('Asha has the remote now.');
  });
  it('the button in the bar follows', () => {
    const button = (given: Partial<RemoteFacts>) => [remoteButton(facts(given)), remoteWhy(facts(given))];
    expect(button({})).toEqual(['ask', null]);
    expect(button({ askedAt: 1 })).toEqual(['cancel', null]);
    expect(button({ holder: 'Asha' })).toEqual(['held', 'Asha has the remote']);
    expect(button({ lost: true })).toEqual(['away', 'Waiting for Dev to come back']);
    expect(button({ mine: true })).toEqual(['none', null]);
  });
});

describe('the remote of my film', () => {
  it('can always be taken back from whoever has it', () => {
    const back = vi.fn();
    const here = givenLine('s', { name: 'Asha', here: true }, back);
    expect([here.strong, here.unlessNamed, here.folded]).toEqual(['Asha has the remote', true, 'never']);
    const away = givenLine('s', { name: 'Asha', here: false }, back);
    expect([away.text, away.unlessNamed, away.folded]).toEqual(['Lost contact with Asha, who has the remote.', false, 'stays']);
    away.actions[0].run();
    expect(back).toHaveBeenCalledOnce();
  });
  it('says why it came back by itself', () => {
    expect(cameBack('Asha', true)).toBe('Asha left. The remote is back with you.');
    expect(cameBack('Asha', false)).toBe('Lost contact with Asha. The remote is back with you.');
  });
});
