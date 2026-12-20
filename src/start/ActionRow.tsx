import { useEffect, useRef, useState } from 'react';
import { normalizeRoomCode } from '@theclearsky/easy-peer-room';
import { Button, Field, Kicker } from '../ui';
import type { DoorAction } from './useDoorAction';

type ActionRowProps = {
  /** The room session exists: rooms can be started and joined. */
  ready: boolean;
  /** The room name on the card is valid. */
  canStart: boolean;
  /** A picked film is being opened, and its room. */
  filmComing: boolean;
  action: DoorAction;
  onPickFilm(): void;
  onStartWithoutFilm(): void;
  onWatchAlone(): void;
  onJoin(code: string): void;
  onHowItWorks(): void;
};

/** What you can do tonight: pick a film, open the room first, watch alone, or join someone. */
function ActionRow({ ready, canStart, filmComing, action, onPickFilm, onStartWithoutFilm, onWatchAlone, onJoin, onHowItWorks }: ActionRowProps) {
  const { pending, failure } = action;
  const [joinText, setJoinText] = useState('');
  // Phones fold the join field behind "Join by link"; wide pages always show it.
  const [joinOpen, setJoinOpen] = useState(false);
  const joinField = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (joinOpen) joinField.current?.focus();
  }, [joinOpen]);
  const joinCode = normalizeRoomCode(joinText);
  const starting = pending === 'create';
  return (
    <div className="st-acts">
      <div className="st-row" data-join-open={joinOpen || undefined}>
        <Button variant="gold" icon="projector" className="st-pick" data-tour="open-file" data-wt="pick-film" disabled={starting} aria-busy={filmComing || undefined} onClick={onPickFilm}>
          Pick a film…
        </Button>
        <Button
          variant="dark"
          className="st-start"
          data-tour="start-room"
          data-wt="start"
          disabled={!ready || !canStart || filmComing || pending !== null}
          aria-busy={!ready || starting || undefined}
          onClick={onStartWithoutFilm}
        >
          {(!ready || starting) && <i className="st-busy" aria-hidden="true" />}
          {!ready ? 'Getting ready…' : starting ? 'Starting…' : 'Start without a film'}
        </Button>
        <Button
          variant="dark"
          className="st-joinby"
          data-tour={joinOpen ? undefined : 'join-code'}
          data-wt="join-by-link"
          aria-expanded={joinOpen}
          onClick={() => setJoinOpen((open) => !open)}
        >
          Join by link
        </Button>
        <Button variant="act-dark" className="st-solo" data-wt="watch-alone" onClick={onWatchAlone}>
          Watch just for me
        </Button>
        <Button variant="act-dark" className="st-how" onClick={onHowItWorks}>
          How it works
        </Button>
        <i className="st-sepv" aria-hidden="true" />
        <form
          className="st-join"
          onSubmit={(event) => {
            event.preventDefault();
            if (joinCode) onJoin(joinCode);
          }}
        >
          <Kicker as="span">Join by link</Kicker>
          <Field
            ref={joinField}
            data-tour="join-code"
            data-wt="join-code"
            aria-label="Invite link or room code"
            placeholder="Paste a link or a room code"
            value={joinText}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            onChange={(event) => setJoinText(event.currentTarget.value)}
          />
          <Button type="submit" variant="dark" data-tour="join-submit" data-wt="join-submit" disabled={!ready || !joinCode || filmComing || pending !== null} aria-busy={pending === 'join' || undefined}>
            {pending === 'join' && <i className="st-busy" aria-hidden="true" />}
            {pending === 'join' ? 'Joining…' : 'Join'}
          </Button>
        </form>
      </div>
      {failure && failure.kind !== 'leave' && (
        <p role="alert" className="st-alert">
          {failure.kind === 'join' ? 'Couldn’t join: ' : 'Couldn’t start the room: '}
          {failure.message}
        </p>
      )}
      {joinText.trim() !== '' && !joinCode && (
        <p className="st-alert" aria-live="polite">
          A room code looks like merry-otter-4821. A whole invite link works too.
        </p>
      )}
    </div>
  );
}

export { ActionRow };
