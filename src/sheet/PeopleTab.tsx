import { Fragment, useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { RoomSession, RoomSnapshot } from '@theclearsky/easy-peer-room';
import type { Invite } from '../invite/inviteModel';
import { useBackCloses } from '../phone/back';
import { CastRow } from '../phone/CastRow';
import { PageHead } from '../phone/PhonePage';
import type { Ask } from '../requests/model';
import type { Question } from '../share/consequences';
import { Button, Icon, Kicker } from '../ui';
import { Choice } from './Choice';
import { InviteMore } from './InviteMore';
import { useKeepFocus } from './keepFocus';
import { OpenCard } from './OpenCard';
import type { MyFilm } from './OpenCard';
import { castOf, leaveNote, myPart, ownerQuestion, removeQuestion, RULE, stoppedByRule, titles, tooLate } from './peopleModel';
import type { Leaving, Person, Showing } from './peopleModel';
import { DoorCard, PersonCard } from './PersonCard';

type PeopleTabProps = {
  session: Pick<RoomSession, 'getSnapshot' | 'setShareRule' | 'setApprover' | 'setShareDefault' | 'transferOwnership' | 'kick' | 'leave'>;
  snapshot: RoomSnapshot;
  /** Who has the remote of the film on screen; null without one. */
  holder: string | null;
  /** Films I am showing. */
  mine: readonly MyFilm[];
  /** Films others are showing. */
  others: readonly Showing[];
  /** Everybody who waits for an answer of mine. */
  asks: readonly Ask[];
  onAnswer(ask: Ask): void;
  onGrant(shareId: string, to: string | null): void;
  /** The app's dialog. */
  onAsk(question: Question): Promise<boolean>;
  onNotice(message: string): void;
  leaving: Leaving;
  /** Asks, where others would notice; false: stay. */
  confirmLeave(): Promise<boolean>;
  invite: Invite | null;
  onSent?: () => void;
  /** On a phone this is a page of its own, and these stand in it. */
  phone?: {
    /** Who waits for an answer of mine, with the answers. */
    doors: ReactNode;
    invitation: ReactNode;
    /** Said under my name: that I have the remote. */
    note: string | null;
  };
};

/** The keyboard goes to the answers of this one at the door, at the foot of the sheet. */
function toAnswer(from: Element, member: string) {
  const row = [...(from.closest('[role="dialog"]')?.querySelectorAll<HTMLElement>('.wt-ask-foot [data-from]') ?? [])].find((one) => one.dataset.from === member);
  row?.scrollIntoView({ block: 'nearest' });
  row?.querySelector('button')?.focus();
}

/** Who is in the room, what each of them may do, and the way out. */
function PeopleTab({ session, snapshot, holder, mine, others, asks, onAnswer, onGrant, onAsk, onNotice, leaving, confirmLeave, invite, onSent, phone }: PeopleTabProps) {
  const { room, me } = snapshot;
  const root = useRef<HTMLDivElement>(null);
  const ids = useId();
  const cast = castOf(snapshot);
  const myself = cast.find((person) => person.me);
  const [open, setOpen] = useState<string | null>(null);
  const opened = cast.find((person) => person.id === open) ?? null;
  useKeepFocus(root);
  useBackCloses(opened !== null, () => setOpen(null));

  // The one whose card lies open is gone: it closes, and says why.
  const last = useRef<Person | null>(null);
  const removed = useRef<string | null>(null);
  const gone = room !== null && open !== null && opened === null;
  useEffect(() => {
    if (opened) last.current = opened;
  });
  useEffect(() => {
    if (!gone) return;
    const who = last.current;
    setOpen(null);
    if (who) onNotice(removed.current === who.id ? `${who.name} is out of the room.` : `${who.name} has left the room.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when they are gone
  }, [gone]);

  // Leaving takes a moment (a goodbye, then the connections close).
  const [going, setGoing] = useState(false);
  const leave = async () => {
    if (going || !(await confirmLeave())) return;
    setGoing(true);
    await session.leave().finally(() => setGoing(false));
  };

  if (!room || !myself) return null;
  const owner = myself.owner;
  const knocks = asks.filter((ask) => ask.kind === 'door' && !room.members[ask.from]);
  const remoteAsks = asks.filter((ask) => ask.kind === 'remote');
  const showing: Showing[] = [...mine.map(({ title }) => ({ title, sharer: me.memberId })), ...others];

  /** The room as it is at this moment: a question may have been open for a while. */
  const act = (person: Person, run: () => void) => {
    const late = tooLate(session.getSnapshot(), person);
    if (late) onNotice(late);
    else run();
  };
  const actsOn = (person: Person) => ({
    onRule: (rule: Person['rule']) => act(person, () => session.setShareRule(person.id, rule)),
    onLetsIn: (yes: boolean) => act(person, () => session.setApprover(person.id, yes)),
    onOwner: async (asked: boolean) => {
      if (asked && !(await onAsk(ownerQuestion(person, room, mine)))) return;
      act(person, () => session.transferOwnership(person.id));
    },
    onRemove: async (asked: boolean) => {
      const theirs = others.filter(({ sharer }) => sharer === person.id);
      if (asked && !(await onAsk(removeQuestion(person, theirs, mine.filter(({ controller }) => controller === person.id))))) return;
      act(person, () => {
        removed.current = person.id;
        void session.kick(person.id);
      });
    },
  });
  const part = owner ? null : myPart(myself, room);
  const ruledOut = room.shareDefault === 'everyone' ? stoppedByRule(cast, showing) : [];

  const openCard = (person: Person, panelId: string) => (
    <OpenCard
      id={panelId}
      person={person}
      room={room}
      showing={showing.filter(({ sharer }) => sharer === person.id)}
      mine={mine}
      asks={remoteAsks}
      onGrant={onGrant}
      onAnswer={onAnswer}
      nameOf={(id) => room.members[id]?.name ?? 'Somebody'}
      acts={owner ? actsOn(person) : null}
    />
  );
  const rules = owner ? (
    <section className='wt-card-sec wt-card-rule' data-tour='room-rule'>
      <Kicker as='h3'>The room’s rule</Kicker>
      <Choice
        label='Who can show films'
        value={room.shareDefault}
        onPick={(value) => session.setShareDefault(value)}
        options={[
          { value: 'everyone', label: RULE.everyone, hook: 'show-everyone' },
          { value: 'nobody', label: RULE.nobody, hook: 'show-nobody' },
        ]}
      />
      <p className='wt-card-p'>
        {ruledOut.length > 0 ? `“${RULE.nobody}” stops ${titles(ruledOut)} for everyone. ` : ''}You can always show films. Open somebody’s card to decide for them alone.
      </p>
    </section>
  ) : (
    part && (
      <section className='wt-card-sec wt-card-rule' data-wt='my-part'>
        <Kicker as='h3'>What you may do here</Kicker>
        <ul className='wt-mypart'>
          {[part.show, part.letIn].map(({ may, text, why }) => (
            <li key={text} data-may={may}>
              <Icon name={may ? 'check' : 'close'} size={14} />
              <b>{text}</b> <span>{phone && text === part.letIn.text && may ? 'Whoever knocks is printed under the names.' : why}</span>
            </li>
          ))}
        </ul>
        <p className='wt-card-p'>{part.change}</p>
      </section>
    )
  );
  const wayOut = (
    <section className='wt-card-sec wt-card-hair wt-leave'>
      <Button variant='act' danger data-wt='leave' aria-disabled={going || undefined} onClick={() => void leave()}>
        {going ? 'Leaving…' : 'Leave the room…'}
      </Button>
      <p className='wt-card-p'>{leaveNote(leaving)}</p>
    </section>
  );
  if (phone)
    return (
      <div ref={root} data-wt='room-panel' className='wt-room-page'>
        <PageHead title={`The room · ${snapshot.online.size} here`} aside={`You are ${me.name}`} />
        <ul className='wt-paper wt-paper--flat wt-cast' aria-label={`People, ${snapshot.online.size} here`}>
          {cast.map((person) => {
            const panelId = `${ids}${person.id}`;
            const isOpen = person.id === open;
            return (
              <li key={person.id}>
                <CastRow
                  person={person}
                  holder={person.id === holder}
                  showing={showing.some(({ sharer }) => sharer === person.id)}
                  note={person.me ? phone.note : null}
                  open={isOpen}
                  panelId={panelId}
                  onToggle={() => setOpen(isOpen ? null : person.id)}
                />
                {isOpen && openCard(person, panelId)}
              </li>
            );
          })}
        </ul>
        {phone.doors}
        {phone.invitation && <div className='wt-leaf-in'>{phone.invitation}</div>}
        <div className='wt-paper wt-paper--flat wt-sheet-page wt-room-rest'>
          {rules}
          {wayOut}
        </div>
      </div>
    );

  return (
    <div ref={root} data-wt='room-panel' className='wt-card-page'>
      <ul className='wt-pcards' aria-label={`People, ${snapshot.online.size} here`}>
        {cast.map((person) => {
          const panelId = `${ids}${person.id}`;
          const isOpen = person.id === open;
          return (
            <Fragment key={person.id}>
              <li>
                <PersonCard person={person} holder={person.id === holder} open={isOpen} panelId={panelId} onToggle={() => setOpen(isOpen ? null : person.id)} />
              </li>
              {isOpen && (
                <li className='wt-pcards-all'>{openCard(person, panelId)}</li>
              )}
            </Fragment>
          );
        })}
        {knocks.map((ask) => (
          <li key={ask.from}>
            <DoorCard ask={ask} onAnswer={() => root.current && toAnswer(root.current, ask.from)} />
          </li>
        ))}
      </ul>

      {rules}

      {invite && <InviteMore invite={invite} onSent={onSent} />}

      {wayOut}
    </div>
  );
}

export { PeopleTab };
