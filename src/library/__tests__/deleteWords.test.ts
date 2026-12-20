import { confirmChoice } from '@theclearsky/easy-folder-management-ui/ui';
import { describe, expect, it } from 'vitest';
import { deleteBody } from '../deleteWords';

const request = { kind: 'delete', label: '"Spirited Evening.mp4"', onDisk: true, openable: 1, otherFiles: 0, hidden: 0, permanent: 1 } as const;

describe('the question before a delete', () => {
  it('agrees in number', () => {
    expect(deleteBody(request)).toBe('It is deleted from your disk. This cannot be undone.');
    expect(deleteBody({ ...request, label: '2 items', openable: 2, permanent: 2 })).toBe('They are deleted from your disk. This cannot be undone.');
    expect(deleteBody({ ...request, label: '12 items', onDisk: false, openable: 12, permanent: 0 })).toBe('They are deleted from this browser’s library. You can undo this until the page is reloaded.');
  });

  it('a single film may be called "2 items"', () => {
    expect(deleteBody({ ...request, label: '"2 items"' })).toMatch(/^It is /);
  });

  it('says what else goes, and what stays gone', () => {
    const folder = { ...request, label: '"Films"', openable: 3, otherFiles: 2 };
    expect(deleteBody({ ...folder, hidden: 1, permanent: 5 })).toContain('1 hidden item inside (like .git) goes too.');
    expect(deleteBody({ ...folder, hidden: 2, permanent: 5 })).toContain('2 hidden items inside (like .git) go too.');
    expect(deleteBody({ ...folder, permanent: 1 })).toContain('1 file cannot be brought back with Undo.');
  });

  it('is what the dialog prints', () => {
    const dialog = confirmChoice({ ...request, label: '2 items', openable: 2, permanent: 2 }, { deleteBody });
    expect(dialog.title).toBe('Delete 2 items?');
    expect(dialog.body).toContain('They are deleted');
  });
});
