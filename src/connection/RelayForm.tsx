import { useEffect, useId, useRef, useSyncExternalStore } from 'react';
import type { InputHTMLAttributes } from 'react';
import { Button, Field, Icon } from '../ui';
import { useNeedsRejoin } from './Rejoin';
import { relayForm } from './relay';
import { EXAMPLE } from './relayModel';
import type { RelayField } from './relayModel';

const PLAIN: InputHTMLAttributes<HTMLInputElement> = { autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false };

/** The fields of a relay server of one's own: checked on request, kept on Save. */
function RelayForm({ inside }: { inside: boolean }) {
  const { draft, saved, dirty, problems, check, done } = useSyncExternalStore(relayForm.subscribe, relayForm.getSnapshot);
  const needsRejoin = useNeedsRejoin(inside); // (says itself that it is saved)
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => relayForm.refresh(), []);

  const goTo = (field: RelayField | null) => {
    if (field) box.current?.querySelector<HTMLInputElement>(`[name="${field}"]`)?.focus();
  };
  const field = (name: RelayField, label: string, rest: InputHTMLAttributes<HTMLInputElement>) => {
    const problem = problems[name];
    return (
      <div className='wt-relay-f'>
        <label htmlFor={id + name}>{label}</label>
        <Field
          {...PLAIN}
          {...rest}
          tone='paper'
          id={id + name}
          name={name}
          value={draft[name]}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${id + name}-why` : undefined}
          onChange={(event) => relayForm.edit(name, event.currentTarget.value)}
          onBlur={() => relayForm.leave(name)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) goTo(relayForm.save());
          }}
        />
        {problem && (
          <p id={`${id + name}-why`} className='wt-relay-why'>
            <Icon name='info' size={14} />
            <span>{problem}</span>
          </p>
        )}
      </div>
    );
  };
  return (
    <div ref={box} role='group' aria-label='Your relay server' className='wt-relay' data-wt='relay-form'>
      {field('url', 'Your relay server', { placeholder: EXAMPLE, inputMode: 'url', autoComplete: 'off' })}
      <div className='wt-relay-two'>
        {field('username', 'Username', { autoComplete: 'off' })}
        {field('credential', 'Password', { type: 'password', autoComplete: 'new-password' })}
      </div>
      <div className='wt-relay-acts'>
        <Button variant='line' size='sm' data-wt='relay-check' aria-busy={check.kind === 'busy'} onClick={() => check.kind !== 'busy' && void relayForm.check().then(goTo)}>
          {check.kind === 'busy' ? 'Checking…' : 'Check relay'}
        </Button>
        <span role='status' className='wt-relay-said' data-kind={check.kind} data-wt='relay-said'>
          {(check.kind === 'ok' || check.kind === 'bad') && (
            <>
              <b>
                <Icon name={check.kind === 'ok' ? 'check' : 'close'} size={14} /> {check.text}
              </b>
              {check.detail && <small>{check.detail}</small>}
            </>
          )}
        </span>
        {dirty && (
          <Button variant='act' data-wt='relay-undo' onClick={relayForm.undo}>
            Undo changes
          </Button>
        )}
        <Button variant='ink' size='sm' data-wt='relay-save' onClick={() => goTo(relayForm.save())}>
          Save
        </Button>
        {saved && (
          <Button variant='act' danger data-wt='relay-remove' onClick={relayForm.remove}>
            Remove
          </Button>
        )}
      </div>
      <p role='status' className='wt-relay-saved'>
        {dirty && 'Not saved yet.'}
        {done === 'saved' && !needsRejoin && `Saved in this browser.${inside ? '' : ' Used from the next room you go to.'}`}
        {done === 'not-kept' && 'This browser did not keep it: it blocks what sites store.'}
        {done === 'removed' && (
          <>
            Relay server removed.{' '}
            <Button variant='act' data-wt='relay-put-back' onClick={relayForm.putBack}>
              Put it back
            </Button>
          </>
        )}
      </p>
    </div>
  );
}

export { RelayForm };
