import { afterEach, describe, expect, it, vi } from 'vitest';
import { inviteMessage, inviteWays, shareInvite } from '../inviteModel';

const invite = { code: 'plucky-cedar-5059', link: 'https://example.org/watch-together/#/room/plucky-cedar-5059', from: 'Asha' };
const text = '🍿 Asha invited you to a watch party on watch-together — room plucky-cedar-5059';

afterEach(() => void vi.unstubAllGlobals());

describe('an invitation', () => {
  it('says who invites and to which room', () => {
    expect(inviteMessage(invite)).toBe(text);
    expect(inviteMessage({ ...invite, from: undefined })).toBe('🍿 Join a watch party on watch-together — room plucky-cedar-5059');
  });
  it('goes out with the same links as always', () => {
    const ways = inviteWays(invite);
    const both = encodeURIComponent(`${text}\n${invite.link}`);
    expect(ways.whatsapp).toBe(`https://wa.me/?text=${both}`);
    expect(ways.telegram).toBe(`https://t.me/share/url?url=${encodeURIComponent(invite.link)}&text=${encodeURIComponent(text)}`);
    expect(ways.facebook).toBe(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent('https://example.org/watch-together/?room=plucky-cedar-5059')}`);
    expect(ways.email).toBe(`mailto:?subject=${encodeURIComponent('Watch party tonight? 🍿')}&body=${both}`);
    expect(ways.text).toBe(`sms:?&body=${both}`);
  });
  it('tells a closed share sheet from a missing one', async () => {
    const withShare = (share?: () => Promise<void>) => vi.stubGlobal('navigator', share ? { share } : {});
    withShare();
    expect(await shareInvite(invite)).toBe('no-sheet');
    withShare(() => Promise.resolve());
    expect(await shareInvite(invite)).toBe('sent');
    withShare(() => Promise.reject(new DOMException('', 'AbortError')));
    expect(await shareInvite(invite)).toBe('closed');
    withShare(() => Promise.reject(new DOMException('', 'NotAllowedError')));
    expect(await shareInvite(invite)).toBe('no-sheet');
  });
});
