import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Invitation } from '../Invitation';

const invite = { code: 'plucky-cedar-5059', link: 'https://example.org/#/room/plucky-cedar-5059', from: 'Asha' };

describe('Invitation', () => {
  const html = renderToStaticMarkup(<Invitation invite={invite} seed={3} owner ground="dark" heading />);
  it('is a button that copies the link, printed with the room and who invites', () => {
    expect(html).toMatch(/<button[^>]*data-wt="invite-copy"[^>]*aria-label="Copy the invitation link"/);
    expect(html).toContain('Plucky Cedar');
    expect(html).toContain('Room plucky-cedar-5059 · From Asha');
    expect(html).toContain('Not yet copied');
  });
  it('has the other ways under it', () => {
    for (const hook of ['invite-share', 'invite-qr', 'invite-more']) expect(html).toContain(`data-wt="${hook}"`);
  });
  it('keeps the place the tutorial points at, and offers to go away only where it can', () => {
    expect(html).toContain('data-tour="share-invite"');
    expect(html).not.toContain('Put the invitation away');
    expect(renderToStaticMarkup(<Invitation invite={invite} seed={3} owner ground="dark" heading onPutAway={() => {}} />)).toContain('Put the invitation away');
  });
});
