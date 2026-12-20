import { describe, expect, it, vi } from 'vitest';
import type { CopyActs } from '../copyLines';
import { copyPrint, incoming, outgoing } from '../copyLines';
import type { TransferView } from '../downloads';
import { formatSize } from '../size';

const acts = (): CopyActs => ({ cancel: vi.fn(), dismiss: vi.fn(), again: vi.fn(), open: vi.fn(), saveToDevice: vi.fn() });
const copy = (given: Partial<TransferView>): TransferView => ({ id: 'c', direction: 'in', shareId: 's', peer: 'p', peerName: 'Dev', name: 'Spirited Evening.mp4', size: 1.4e9, done: 0, rate: 0, since: 1, status: 'asking', byThem: false, error: null, fileId: null, ...given });
const said = (line: ReturnType<typeof incoming>) => line && [[line.strong, line.text, line.after].filter(Boolean).join(' '), ...line.actions.map(({ label }) => label), line.onDismiss && 'x'].filter(Boolean).join(' | ');
const mine = (given: Partial<TransferView>, how = acts()) => said(incoming(copy(given), how));
const theirs = (given: Partial<TransferView>) => said(outgoing(copy({ direction: 'out', peerName: 'Asha', ...given }), 7, acts()));

describe('a copy I asked for', () => {
  it('every state in words', () => {
    expect(mine({})).toBe('Asked Dev for a copy (1.4 GB) | Cancel');
    expect(mine({ status: 'transferring', done: 0.6e9, rate: 12.3e6 })).toBe('42% of 1.4 GB 12 MB/s | Cancel');
    expect(mine({ status: 'saving' })).toBe('Nearly done…');
    expect(mine({ status: 'done' })).toBe('Copy saved to your library. | Open | Save to device | x');
    expect(mine({ status: 'declined' })).toBe('Dev said no to a copy. | Ask again | x');
    expect(mine({ status: 'unanswered' })).toBe('No answer from Dev. | Ask again | x');
    expect(mine({ status: 'cancelled', byThem: true })).toBe('Dev stopped sending the copy. | Ask again | x');
    expect(mine({ status: 'cancelled' })).toBeNull(); // I know: I did it
    expect(mine({ status: 'failed', error: 'There is not enough space for it here.' })).toBe('No copy. There is not enough space for it here. | Try again | x');
  });
  it('nobody to ask: no button for it', () => {
    expect(mine({ status: 'failed', error: 'Lost contact with Dev.' }, { ...acts(), again: undefined })).toBe('No copy. Lost contact with Dev. | x');
  });
});

describe('a copy I send', () => {
  it('every state in words', () => {
    expect(theirs({})).toBeNull(); // a request I have to answer
    expect(theirs({ status: 'transferring', done: 0.6e9 })).toBe('42% of 1.4 GB | Stop');
    expect(theirs({ status: 'done' })).toBe('The copy is sent. | x');
    expect(theirs({ status: 'cancelled', byThem: true })).toBe('Stopped the copy. | x');
    expect(theirs({ status: 'cancelled' })).toBeNull();
    expect(theirs({ status: 'failed', error: 'The connection was lost.' })).toBe('The copy stopped. The connection was lost. | x');
  });
});

describe('on the strip', () => {
  it('only while a copy is moving', () => {
    expect(copyPrint([copy({}), copy({ status: 'done' })])).toBeNull();
    expect(copyPrint([copy({ status: 'transferring', done: 0.7e9 })])).toEqual({ label: 'Saving a copy', percent: 50 });
    expect(copyPrint([copy({ direction: 'out', peerName: 'Asha', status: 'transferring' })])).toEqual({ label: 'Sending Asha a copy', percent: 0 });
  });
  it('sizes as they are printed', () => {
    expect([1.4e9, 47e6, 820e3].map(formatSize)).toEqual(['1.4 GB', '47 MB', '820 KB']);
  });
});
