import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { renderSVG } from 'uqr';
import { roomTitle } from '../join/roomTitle';
import { Button, cx, Icon, Kicker, Rules, Stamp, Title } from '../ui';
import type { IconName } from '../ui';
import { copyText, INSTAGRAM_MESSAGES, inviteText, inviteWays, shareInvite } from './inviteModel';
import type { Invite } from './inviteModel';
import './invite.css';

type InvitationProps = {
  invite: Invite;
  /** My stamp on the card. */
  seed: number;
  owner: boolean;
  /** What it lies on: the film or a night page, or the paper of a popover. */
  ground: 'dark' | 'paper';
  /** Prints "The invitation · Not yet copied" over the card. */
  heading?: boolean;
  /** The link is on its way: copied, or handed to another app. */
  onSent?: () => void;
  onNotice?: (message: string) => void;
  /** With it, a small close button beside the heading. */
  onPutAway?: () => void;
};

const COPIED_MS = 2000;

/** Every way to hand the link over: the card copies it, the rest is one row below. */
function Invitation({ invite, seed, owner, ground, heading = false, onSent, onNotice, onPutAway }: InvitationProps) {
  const { code, link, from } = invite;
  const [copied, setCopied] = useState(false);
  // Counts the refusals, so each one selects the link again.
  const [refused, setRefused] = useState(0);
  const [more, setMore] = useState<'qr' | 'ways' | null>(null);
  const linkField = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);
  useLayoutEffect(() => {
    if (refused === 0) return;
    linkField.current?.focus();
    linkField.current?.select();
  }, [refused]);
  const qr = useMemo(() => (more === 'qr' ? renderSVG(link, { border: 2, whiteColor: '#fffdf7', blackColor: '#0b0a08' }) : ''), [more, link]);
  const ways = inviteWays(invite);

  const copy = async (text = link): Promise<boolean> => {
    const ok = await copyText(text);
    if (ok) {
      setCopied(true);
      setRefused(0);
      onSent?.();
    } else setRefused((times) => times + 1);
    return ok;
  };
  /** The phone's own sheet, which has everything installed on it; without one, a copy. */
  const share = async () => {
    const how = await shareInvite(invite);
    if (how === 'sent') onSent?.();
    else if (how === 'no-sheet') await copy();
  };
  const instagram = async () => {
    const how = await shareInvite(invite);
    if (how === 'sent') return onSent?.();
    if (how === 'closed' || !(await copy(inviteText(invite)))) return;
    onNotice?.('Invite copied. Paste it into an Instagram message.');
    window.open(INSTAGRAM_MESSAGES, '_blank', 'noopener,noreferrer');
  };

  const plain = ground === 'dark' ? 'dark' : 'line';
  const way = (icon: IconName, label: string, href: string, outside = true) => (
    <a className={`wt-btn wt-btn--sm wt-btn--${plain}`} href={href} onClick={onSent} {...(outside ? { target: '_blank', rel: 'noreferrer' } : {})}>
      <Icon name={icon} size={14} />
      {label}
    </a>
  );
  const toggle = (which: 'qr' | 'ways') => setMore((current) => (current === which ? null : which));
  return (
    <div className="wt-invitation" data-ground={ground} data-tour="share-invite">
      {heading && (
        <div className="wt-invitation-h">
          <Kicker tone="dark">
            The invitation ·{' '}
            {copied ? (
              'Copied'
            ) : (
              <>
                <span className="wt-mouse">Not yet copied</span>
                <span className="wt-finger">Tap it to copy the link</span>
              </>
            )}
          </Kicker>
          {onPutAway && (
            <button type="button" className="wt-invitation-x" aria-label="Put the invitation away" title="Put it away. INVITE brings it back." onClick={onPutAway}>
              <Icon name="close" size={14} />
            </button>
          )}
        </div>
      )}
      <button type="button" className="wt-paper wt-paper--slip wt-post" data-wt="invite-copy" aria-label="Copy the invitation link" onClick={() => void copy()}>
        <Rules x={14} y={10} />
        <span className="wt-post-l">
          <Kicker as="span">You’re invited</Kicker>
          <Title size="t5">{roomTitle(code)}</Title>
          <Kicker as="span" className="wt-post-k">
            Room {code}
            {from && ` · From ${from}`}
          </Kicker>
          <span className="wt-post-copy">
            <Icon name={copied ? 'check' : 'copy'} size={14} />
            {copied ? (
              'Copied'
            ) : (
              <>
                <span className="wt-mouse">Click the card to copy the link</span>
                <span className="wt-finger">Tap to copy</span>
              </>
            )}
          </span>
        </span>
        <i className="wt-post-v" aria-hidden="true" />
        <span className="wt-post-r" aria-hidden="true">
          <Stamp name={from} seed={seed} size="lg" owner={owner} />
          <i />
          <i />
          <i />
        </span>
      </button>
      <span className="wt-sr" role="status">
        {copied ? 'Invitation link copied' : ''}
      </span>
      {refused > 0 && (
        <div className="wt-invitation-refused">
          <input ref={linkField} readOnly data-wt="invite-link" aria-label="Invite link" className={ground === 'dark' ? 'wt-field' : 'wt-field-paper'} value={link} onFocus={(event) => event.currentTarget.select()} />
          <p role="alert">Couldn’t copy automatically — the link above is selected; copy it yourself.</p>
        </div>
      )}
      <div className="wt-invitation-row">
        <Button variant={plain} icon="share" iconSize={14} data-wt="invite-share" onClick={() => void share()}>
          Share…
        </Button>
        <Button variant={plain} icon="qr" iconSize={14} data-wt="invite-qr" aria-expanded={more === 'qr'} onClick={() => toggle('qr')}>
          QR
        </Button>
        <Button variant={ground === 'dark' ? 'act-dark' : 'act'} iconAfter="chev" className="wt-invitation-more" data-wt="invite-more" aria-expanded={more === 'ways'} onClick={() => toggle('ways')}>
          More ways
        </Button>
      </div>
      {more === 'ways' && (
        <div className="wt-invitation-ways" role="group" aria-label="Send the invite with">
          {way('wa', 'WhatsApp', ways.whatsapp)}
          {way('tg', 'Telegram', ways.telegram)}
          {way('fb', 'Facebook', ways.facebook)}
          <Button variant={plain} size="sm" icon="ig" onClick={() => void instagram()}>
            Instagram
          </Button>
          {way('mail', 'Email', ways.email, false)}
          <span className={cx('wt-finger')}>{way('sms', 'Text', ways.text, false)}</span>
        </div>
      )}
      {more === 'qr' && (
        <div className="wt-invitation-qr">
          <div
            role="img"
            aria-label={`QR code for the invite link to room ${code}`}
            // The code drawn from our own link: no outside markup.
            dangerouslySetInnerHTML={{ __html: qr }}
          />
          <p>Point a phone camera here to open the invitation. Handy for the person on the sofa next to you.</p>
        </div>
      )}
    </div>
  );
}

export { Invitation };
