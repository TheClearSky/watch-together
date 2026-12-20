import type { RoomState } from '@theclearsky/easy-peer-room';
import type { Ask } from '../requests/model';
import { filmLabel } from '../start/filmLabel';
import { Button, HoldSeal, initialOf, Kicker } from '../ui';
import { Choice } from './Choice';
import { aboutPerson, capsName, ruleInherited, titles } from './peopleModel';
import type { Person } from './peopleModel';

/** A film of mine and its remote. */
type MyFilm = { shareId: string; title: string; onStream: number; controller: string | null };

type OwnerActs = {
  onRule(rule: Person['rule']): void;
  onLetsIn(yes: boolean): void;
  /** `asked`: the plain way, which asks first. */
  onOwner(asked: boolean): void;
  onRemove(asked: boolean): void;
};

type OpenCardProps = {
  id: string;
  person: Person;
  room: RoomState;
  /** Films this person is showing. */
  showing: readonly { title: string }[];
  mine: readonly MyFilm[];
  /** Who of the room asks me for a remote. */
  asks: readonly Ask[];
  onGrant(shareId: string, to: string | null): void;
  onAnswer(ask: Ask): void;
  nameOf(id: string): string;
  /** Only when the room is mine. */
  acts: OwnerActs | null;
};

/** What lies open under somebody's card: what they may do, and what I may do about it. */
function OpenCard({ id, person, room, showing, mine, asks, onGrant, onAnswer, nameOf, acts }: OpenCardProps) {
  const { name } = person;
  const ruled = acts && !person.owner;
  // Their film goes off at once when they may not show films any more.
  const stops = ruled && person.mayShow && showing.length > 0;
  return (
    <div id={id} role='group' aria-label={name} className='wt-popen' data-wt='person-open' data-member={person.id}>
      {ruled ? (
        <>
          <Choice
            label='May show films'
            value={person.rule}
            onPick={acts.onRule}
            options={[
              { value: 'inherit', label: ruleInherited(room.shareDefault), hook: 'show-inherit' },
              { value: 'allow', label: 'Always', hook: 'show-allow' },
              { value: 'deny', label: 'Never', hook: 'show-deny' },
            ]}
          />
          <Choice
            label='Can let people in'
            value={person.letsIn ? 'yes' : 'no'}
            onPick={(value) => acts.onLetsIn(value === 'yes')}
            options={[
              { value: 'yes', label: 'Yes', hook: 'approver' },
              { value: 'no', label: 'No', hook: 'approver-no' },
            ]}
          />
          {stops && (
            <p className='wt-card-p'>
              {name} is showing {titles(showing)}. “Never” stops it for everyone.
            </p>
          )}
        </>
      ) : (
        aboutPerson(person, room).map((line) => (
          <p key={line} className='wt-card-p'>
            {line}
          </p>
        ))
      )}
      {!person.me &&
        mine.map((film) => {
          const ask = asks.find((one) => one.about === film.shareId && one.from === person.id);
          const has = film.controller === person.id;
          return (
            <div key={film.shareId} className='wt-premote' data-wt='person-remote'>
              <Kicker as='span' className='wt-pc-k'>
                The remote
              </Kicker>
              <span className='wt-card-p'>
                {has
                  ? `${name} has it for ${filmLabel(film.title).title}.`
                  : ask
                    ? `${name} asks for it.`
                    : film.controller
                      ? `${nameOf(film.controller)} has it for ${filmLabel(film.title).title}.`
                      : `You have it for ${filmLabel(film.title).title}.`}
              </span>
              {has ? (
                <Button variant='line' size='sm' data-wt='take-back' aria-label={`Take the remote back from ${name}`} onClick={() => onGrant(film.shareId, null)}>
                  Take back
                </Button>
              ) : person.here ? (
                <Button variant='line' size='sm' data-wt='give-remote' aria-label={`Give ${name} the remote`} onClick={() => (ask ? onAnswer(ask) : onGrant(film.shareId, person.id))}>
                  Give
                </Button>
              ) : null}
            </div>
          );
        })}
      {ruled && (
        <div className='wt-pseals'>
          <span data-wt='make-owner'>
            <HoldSeal letter={initialOf(name) ?? undefined} label={`Hold to make ${name} the owner`} hint={`You keep your seat; ${capsName(name) ? `${name} decides` : 'they decide'} who comes in`} onConfirm={() => acts.onOwner(false)} onFallback={() => acts.onOwner(true)} />
          </span>
          <span data-wt='remove'>
            <HoldSeal icon='close' size={36} label={`Hold to remove ${name}`} hint='They cannot knock again' onConfirm={() => acts.onRemove(false)} onFallback={() => acts.onRemove(true)} />
          </span>
        </div>
      )}
    </div>
  );
}

export { OpenCard };
export type { MyFilm };
