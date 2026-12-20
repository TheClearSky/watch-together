import { describe, expect, it } from 'vitest';
import { routes } from '../routes';

describe('scaffold', () => {
  it('routes the app root, room links, and any other address', () => {
    expect(routes.map((route) => route.path)).toEqual(['/', '/room/:code', '*']);
  });
});
