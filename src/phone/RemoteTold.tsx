import type { Ref } from 'react';
import { SettledButton } from '../requests/SettledButton';
import { useCarriedFocus } from '../requests/AskActions';
import type { Line } from '../requests/line';
import { ExpiryRule, Icon, RemoteMark } from '../ui';
import './phone.css';

/** The remote of the film on screen, as a phone prints it under the film. */
type RemoteNow = {
  /** What I asked for, what I have, or what came of it. */
  line: Line | null;
  /** Somebody else it was given to. */
  holder: string | null;
  /** Only on a film of mine. */
  onTakeBack?: () => void;
};

type RemoteToldProps = RemoteNow & { ref: Ref<HTMLDivElement>; inert: boolean };

/** One line between the player's bar and the chat; nothing while the remote is where it belongs. */
function RemoteTold({ line, holder, onTakeBack, ref, inert }: RemoteToldProps) {
  const acts = useCarriedFocus(line?.topic ?? 'remote');
  if (line === null && holder === null) return null;
  const buttons = line !== null ? line.actions.length > 0 || line.onDismiss !== undefined : onTakeBack !== undefined;
  return (
    <div ref={ref} inert={inert} className='wt-told' data-acts={buttons || undefined} role='group' aria-label='The remote' data-wt={line ? line.hook : 'remote-holder'}>
      {line ? (
        <span className='wt-told-w' title={[line.strong, line.text].filter(Boolean).join(' ')}>
          {line.strong && <b>{line.strong}</b>} {line.text}
        </span>
      ) : (
        <RemoteMark context='dark-line' holder>
          <b className='wt-told-n'>{holder}</b>
        </RemoteMark>
      )}
      {buttons && (
        <span ref={acts} className='wt-told-acts'>
          {line?.clock && <ExpiryRule key={line.id} {...line.clock} />}
          {line?.actions.map((action, index) => (
            <SettledButton key={index} place={`${line.id} told`} variant='act-dark' cap data-wt={action.hook} data-answer={String(index)} aria-label={action.say} onClick={action.run}>
              {action.label}
            </SettledButton>
          ))}
          {line === null && onTakeBack && (
            <SettledButton place={`${holder} told`} variant='act-dark' cap data-wt='band-take-back' aria-label={`Take the remote back from ${holder}`} onClick={onTakeBack}>
              Take back
            </SettledButton>
          )}
          {line?.onDismiss && (
            <button type='button' className='wt-told-x' aria-label='Dismiss' data-answer='x' onClick={line.onDismiss}>
              <Icon name='close' size={14} />
            </button>
          )}
        </span>
      )}
    </div>
  );
}

export { RemoteTold };
