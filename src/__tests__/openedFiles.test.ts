import { createMemoryStore } from '@theclearsky/easy-folder-management-ui';
import { describe, expect, it } from 'vitest';
import { OpenedFiles } from '../library/openedFiles';

const film = (name: string) => ({ file: new File(['x'], name) });

describe('what an earlier session left behind', () => {
  it('is forgotten without its tab; a film picked while the page was starting is kept', async () => {
    const store = createMemoryStore();
    const [tabbed, closed, again] = await new OpenedFiles(store).add([film('tabbed.mp4'), film('closed.mp4'), film('again.mp4')]);

    const files = new OpenedFiles(store);
    const [fresh, same] = await files.add([film('fresh.mp4'), film('again.mp4')]); // before the tabs are back
    expect(same).toBe(again);
    files.forgetLeftovers(new Set([tabbed]));
    expect(files.ids().sort()).toEqual([tabbed, fresh, again].sort());
    expect(files.get(fresh)?.file).toBeTruthy();
    expect(files.get(closed)).toBeUndefined();

    await files.forget(again);
    expect(new Set(files.ids())).toEqual(new Set([tabbed, fresh]));
  });
});
