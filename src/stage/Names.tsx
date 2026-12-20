import { Fragment } from 'react';
import { Button, Diamond, RemoteMark, Stamp } from '../ui';
import type { Person } from './bandModel';

type NamesProps = {
  context: 'line' | 'strip';
  people: readonly Person[];
  /** Who has the remote of the film on screen; null when no film is shown. */
  holder: string | null;
  /** The film is mine and someone else has its remote. */
  onTakeBack?: () => void;
};

/** Who is here, each with their stamp; the remote is billed beside its holder. */
function Names({ context, people, holder, onTakeBack }: NamesProps) {
  return (
    <span className={`wt-names wt-names--${context}`}>
      {people.map((person, index) => {
        const holds = person.id === holder;
        return (
          <Fragment key={person.id}>
            {index > 0 && <Diamond tight />}
            <span className='wt-name'>
              <Stamp name={person.name} seed={person.seed} owner={person.owner} size={context === 'line' ? 'xs' : 'sm'} />
              <RemoteMark context={context} holder={holds}>
                <b>{person.name}</b>
              </RemoteMark>
              {person.me && <span className='wt-name-you'>You</span>}
              {holds && onTakeBack && (
                <Button variant='act' cap data-wt='band-take-back' className='wt-foot-act' onClick={onTakeBack}>
                  Take back
                </Button>
              )}
            </span>
          </Fragment>
        );
      })}
    </span>
  );
}

export { Names };
