import { avatarSeed } from '../social/Avatar';
import type { Person } from '../sheet/peopleModel';
import { roleOf } from '../sheet/peopleModel';
import { cx, RemoteMark, Stamp, Title } from '../ui';
import './phone.css';

type CastRowProps = {
  person: Person;
  /** Has the remote of the film on screen. */
  holder: boolean;
  /** Shows a film to the room. */
  showing: boolean;
  /** Said under my own name: "You have the remote · Dev can take it back". */
  note: string | null;
  open: boolean;
  panelId: string;
  onToggle(): void;
};

/** What is printed at the end of the row: who runs the room, who shows a film, and what differs from the rule. */
function castMark(person: Person, showing: boolean): string {
  const { owner, me, letsIn, rule } = person;
  const parts = [owner && 'Owner', showing && 'Showing', me && 'You', !owner && !me && (letsIn || rule !== 'inherit') && roleOf(person)];
  return parts.filter(Boolean).join(' · ');
}

/** One person of the room, on the room's page of a phone. A press opens what they may do. */
function CastRow({ person, holder, showing, note, open, panelId, onToggle }: CastRowProps) {
  const { id, name, avatar, owner, here } = person;
  return (
    <button type='button' data-wt='person' data-member={id} className={cx('wt-cast-row', open && 'wt-cast-row--open')} title={name} aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={onToggle}>
      <Stamp name={name} seed={avatarSeed(avatar, id)} size='md' owner={owner} />
      <span className='wt-cast-w'>
        <RemoteMark context='cast' holder={holder}>
          <Title size='t5' className='wt-cast-n'>
            {name}
          </Title>
        </RemoteMark>
        {note && <span className='wt-cast-note'>{note}</span>}
      </span>
      <span className='wt-cast-marks'>
        <span className='wt-mark'>{castMark(person, showing)}</span>
        {here ? (
          <span className='wt-sr' data-wt='online'>
            Here
          </span>
        ) : (
          <span className='wt-mark' data-wt='offline'>
            Away
          </span>
        )}
      </span>
    </button>
  );
}

export { CastRow, castMark };
