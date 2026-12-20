import { useLayoutEffect, useRef, useState } from 'react';
import type { Ask } from '../requests/model';
import { avatarSeed } from '../social/Avatar';
import { cx, formatLeft, Icon, KNOCK_WINDOW_MS, expiryLeftMs, RemoteMark, Stamp, Title, useExpiryNow } from '../ui';
import type { Person } from './peopleModel';
import { roleOf } from './peopleModel';

/** Between a name and "has the remote" beside it. */
const CREDIT_GAP_PX = 11;

type PersonCardProps = {
  person: Person;
  /** Has the remote of the film on screen. */
  holder: boolean;
  open: boolean;
  /** The id of what opens under the card. */
  panelId: string;
  onToggle(): void;
};

/** One person of the room: their stamp, their name and their part in it. */
function PersonCard({ person, holder, open, panelId, onToggle }: PersonCardProps) {
  const { id, name, avatar, owner, here } = person;
  const card = useRef<HTMLButtonElement>(null);
  // "Has the remote" stands beside the name, and beside the stamp when the name needs the line.
  const [high, setHigh] = useState(false);
  useLayoutEffect(() => {
    const box = card.current;
    if (!box || !holder) return undefined;
    const fit = () => {
      const { paddingLeft, paddingRight } = getComputedStyle(box);
      const width = (css: string) => box.querySelector(css)?.getBoundingClientRect().width ?? 0;
      setHigh(width('.wt-pcard-n') + CREDIT_GAP_PX + width('.wt-rm-credit') > box.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight));
    };
    fit();
    let live = true;
    void document.fonts.ready.then(() => live && fit());
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => {
      live = false;
      observer.disconnect();
    };
  }, [holder, name]);
  return (
    <button ref={card} type='button' data-wt='person' data-member={id} className={cx('wt-pcard', open && 'wt-pcard--open')} title={name} aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={onToggle}>
      <Stamp name={name} seed={avatarSeed(avatar, id)} size='md' owner={owner} />
      <RemoteMark context='card' holder={holder} className={high ? 'wt-pcard-high' : undefined}>
        <Title size='t22' className='wt-pcard-n'>
          {name}
        </Title>
      </RemoteMark>
      <span className='wt-mark'>{roleOf(person)}</span>
      {here ? (
        <span className='wt-sr' data-wt='online'>
          Here
        </span>
      ) : (
        <span className='wt-mark wt-pcard-away' data-wt='offline'>
          Away
        </span>
      )}
      <Icon name='chev' size={14} className='wt-pcard-ch' />
    </button>
  );
}

/** Somebody at the door: a blank stamp, and how long they will wait. A press leads to the answers. */
function DoorCard({ ask, onAnswer }: { ask: Ask; onAnswer(): void }) {
  const now = useExpiryNow(ask.since, KNOCK_WINDOW_MS);
  const left = expiryLeftMs(ask.since, KNOCK_WINDOW_MS, now);
  return (
    <button type='button' data-wt='door-card' className='wt-pcard wt-pcard--door' title={ask.name} aria-label={`${ask.name} is at the door. Answer.`} onClick={onAnswer}>
      <Stamp name={ask.name} size='md' hollow />
      <Title size='t22' className='wt-pcard-n'>
        {ask.name}
      </Title>
      <span className='wt-mark'>At the door{left > 0 && ` · ${formatLeft(left)}`}</span>
    </button>
  );
}

export { DoorCard, PersonCard };
