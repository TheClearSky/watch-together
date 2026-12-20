import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { renderSVG } from 'uqr';
import type { Invite } from '../invite/inviteModel';
import { useSendInvite } from '../invite/useSendInvite';
import { Button, Kicker } from '../ui';

/** The link on one line: to copy, to send, or to point a phone at. */
function InviteMore({ invite, onSent }: { invite: Invite; onSent?: () => void }) {
  const { copied, refused, copy, share } = useSendInvite(invite, onSent);
  const [qr, setQr] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (refused === 0) return;
    field.current?.focus();
    field.current?.select();
  }, [refused]);
  const code = useMemo(() => (qr ? renderSVG(invite.link, { border: 2, whiteColor: '#fffdf7', blackColor: '#0b0a08' }) : ''), [qr, invite.link]);
  return (
    <section className='wt-card-sec wt-card-hair' data-tour='share-invite'>
      <Kicker as='h3'>Invite more</Kicker>
      <div className='wt-more-invite'>
        {refused > 0 ? (
          <input ref={field} readOnly data-wt='invite-link' aria-label='Invite link' className='wt-field-paper' value={invite.link} onFocus={(event) => event.currentTarget.select()} />
        ) : (
          <span className='wt-more-link' title={invite.link}>
            …/#/room/{invite.code}
          </span>
        )}
        <span className='wt-more-acts'>
          <Button variant='ink' size='sm' cap icon={copied ? 'check' : 'copy'} data-wt='invite-copy' aria-label='Copy the invitation link' onClick={() => void copy()}>
            {copied ? 'Copied' : 'Copy'}
          </Button>
          <Button variant='line' size='sm' cap icon='share' data-wt='invite-share' onClick={() => void share()}>
            Share…
          </Button>
          <Button variant='line' size='sm' cap icon='qr' data-wt='invite-qr' aria-expanded={qr} onClick={() => setQr(!qr)}>
            QR
          </Button>
        </span>
      </div>
      <span className='wt-sr' role='status'>
        {copied ? 'Invitation link copied' : ''}
      </span>
      {refused > 0 && (
        <p role='alert' className='wt-card-p'>
          Couldn’t copy automatically — the link is selected; copy it yourself.
        </p>
      )}
      {qr && (
        <div className='wt-more-qr'>
          <div
            role='img'
            aria-label={`QR code for the invite link to room ${invite.code}`}
            // The code drawn from our own link: no outside markup.
            dangerouslySetInnerHTML={{ __html: code }}
          />
          <p className='wt-card-p'>Point a phone camera here to open the invitation.</p>
        </div>
      )}
    </section>
  );
}

export { InviteMore };
