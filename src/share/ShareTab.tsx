import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { FileLibrary } from '@theclearsky/easy-folder-management-ui';
import { getLinkStatus, linkStatusVersion, subscribeLinkStatus } from '@theclearsky/easy-peer-room';
import { useMediaQuery } from '../app/useMediaQuery';
import { pickOneVideo } from '../library/openedFiles';
import type { OpenedFiles } from '../library/openedFiles';
import { playerKey } from '../player/keys';
import { VideoPlayer } from '../player/VideoPlayer';
import type { SubtitlePayload, VideoPlayerProps } from '../player/VideoPlayer';
import { Button } from '../ui';
import type { LocalCopy } from './findLocalCopy';
import { findLocalCopy, matchesShare } from './findLocalCopy';
import { useLocalSync } from './localSync';
import { NightSlip } from './NightSlip';
import { keepOwnCopy, ownCopyOf } from './ownCopy';
import { Position, PositionCard } from './PositionCard';
import { retryLink } from './retryLink';
import type { ShareController, ShareView } from './shareController';
import { SourceSwitch } from './SourceSwitch';
import { WaitingBlock } from './WaitingBlock';
import { endingWords, noteWords, streamWait } from './watchWords';
import type { Ending, ShareNote } from './watchWords';
import './share.css';

/**
 * Somebody else's film, as I watch it: their stream, or my own copy.
 *
 *  - THEIR STREAM: their picture arrives live; nothing is needed on my side.
 *  - MY OWN COPY: I play my own identical file, kept in time (localSync).
 *
 * When my library or opened files hold the same file (same size and sampled
 * hash), that is SAID; it never switches on its own, but for one case: I was
 * watching my copy of this very film before the page was loaded again. I can
 * also pick a file by hand; a different one is refused, with the reason.
 *
 * While there is no picture, a card says where the film is by the sharer's
 * clock, which needs no stream.
 */

type ShareTabProps = {
  shareId: string;
  shares: ShareController;
  library: FileLibrary;
  openedFiles: OpenedFiles;
  /** Changes when there are other files to look for my own copy in. */
  filesKey: string;
  volume: number;
  muted: boolean;
  onVolumeChange(volume: number, muted: boolean): void;
  /** The way to ask for the remote, for the player's bar. */
  remote?: React.ReactNode;
  /** "Save a copy", for a phone's bar: elsewhere it is in the band. */
  saveCopy?: React.ReactNode;
  /** The sharer's embedded subtitles (stream mode has no file to read). */
  remoteSubtitles?: SubtitlePayload | null;
  /** Ask the sharer for them (called once the stream is watched). */
  onRequestSubtitles?(): void;
  /** The player's part in the stage: the fold, fullscreen, the subtitles' room. */
  stage: Required<Pick<VideoPlayerProps, 'onChromeChange' | 'keepChrome' | 'fullscreenTarget' | 'subtitleLift'>> & Pick<VideoPlayerProps, 'onTap'>;
  /** The controls are up; what lies over the film here comes and goes with them. */
  shown: boolean;
  /** Whoever shows it is no longer in the room. */
  sharerLeft: boolean;
  /** Away from a film that is over. */
  onBack: { label: string; run(): void };
};

/** A wait this long gets a "Try again". */
const PATIENCE_S = 8;
/** "They switched to…" stays this long over a picture. */
const SWITCHED_MS = 20_000;
/** No room in the player's bar for where the film comes from: it has a line of its own. */
const NARROW = '(max-width: 767px)';

const keyOf = (view: ShareView | undefined) => (view?.fingerprint ? `${view.fingerprint.size}:${view.fingerprint.sampleHash}` : null);

function endingOf(view: ShareView | undefined, left: boolean): Ending {
  if (!view) return 'gone';
  return left ? 'left' : view.lost ? 'lost' : 'stopped';
}

function ShareTab(props: ShareTabProps) {
  const { shareId, shares } = props;
  const snapshot = useSyncExternalStore(shares.subscribe, shares.getSnapshot);
  const view = snapshot.shares.find((share) => share.shareId === shareId) ?? shares.view(shareId);
  const over = !view || view.ended;
  const narrow = useMediaQuery(NARROW);
  /** null: nothing has come yet, and no copy of mine was chosen. */
  const [mode, setMode] = useState<'stream' | 'local' | null>(null);
  /** My file, and the fingerprint it was found to have. */
  const [mine, setMine] = useState<{ file: File; key: string } | null>(null);
  const [copy, setCopy] = useState<{ copy: LocalCopy; key: string } | null>(null);
  /** The film I was watching from my own file before the page was loaded again. */
  const before = useRef(useState(() => ownCopyOf(shareId))[0]);
  /** The offer to play my own copy was declined. */
  const [declined, setDeclined] = useState(false);
  const [note, setNote] = useState<ShareNote | null>(null);
  const checking = note?.kind === 'checking';
  const [element, setElement] = useState<HTMLVideoElement | null>(null);
  const [, setTick] = useState(0);
  const clock = shares.clock(shareId);
  const hasControl = shares.hasControl(shareId);
  // Streaming needs a DIRECT connection to the sharer; over the relay bus only
  // my own copy works. The tick re-reads it as the connection settles.
  const canStream = shares.canStreamFrom(shareId);
  useSyncExternalStore(subscribeLinkStatus, linkStatusVersion);

  // Their stream as soon as it is possible, unless I chose my own copy.
  useEffect(() => {
    if (mode === null && !over && canStream) setMode('stream');
  }, [mode, over, canStream]);

  // A stream has no file to read subtitles from: ask the sharer (again after
  // a reconnect, and when the share moves to another film; the relay pushes
  // those itself once asked).
  const requestSubtitles = useRef(props.onRequestSubtitles);
  requestSubtitles.current = props.onRequestSubtitles;
  useEffect(() => {
    if (mode === 'stream' && view && !view.lost && !view.ended) requestSubtitles.current?.();
  }, [mode, view?.lost, view?.ended, view?.sharer, view]);

  useEffect(() => {
    if (mode === 'stream') shares.watchStream(shareId);
    else shares.stopStream(shareId);
  }, [mode, shareId, shares]);
  // The clock runs without a stream too: the card tells where the film is.
  useEffect(() => {
    if (!over) shares.startClock(shareId);
  }, [over, shareId, shares]);
  useEffect(
    () => () => {
      shares.stopStream(shareId);
      shares.stopClock(shareId);
    },
    [shareId, shares],
  );

  // Look for my own copy once the fingerprint is known, again when they move
  // to another film, and when there are other files to look in.
  const fingerprintKey = keyOf(view);
  const found = copy !== null && copy.key === fingerprintKey ? copy.copy : null;
  useEffect(() => setDeclined(false), [fingerprintKey]);
  useEffect(() => {
    if (!view?.fingerprint || fingerprintKey === null) return;
    let cancelled = false;
    void findLocalCopy(view.fingerprint, { openedFiles: props.openedFiles, library: props.library }).then((copy) => {
      if (!cancelled) setCopy(copy && { copy, key: fingerprintKey });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the fingerprint
  }, [fingerprintKey, props.filesKey]);

  // My copy, as before the reload: once, and only if it is this film and can
  // be read without asking. `stream` by then is only what came first.
  useEffect(() => {
    if (over || fingerprintKey === null || before.current === null) return;
    if (before.current === fingerprintKey && !found) return; // not found yet
    const same = before.current === fingerprintKey;
    before.current = null; // another film: that is a new choice
    if (!found || !same || mode === 'local') return;
    setMine({ file: found.file, key: fingerprintKey });
    setMode('local');
  }, [found, fingerprintKey, mode, over]);
  useEffect(() => {
    if (mode === 'local' && mine) keepOwnCopy(shareId, mine.key);
  }, [mode, mine, shareId]);
  /** I chose their stream: that holds after a reload too. */
  const chooseStream = () => {
    before.current = null;
    keepOwnCopy(shareId, null);
  };
  const reconnect = () => {
    chooseStream();
    shares.reconnectStream(shareId);
  };

  // They moved on to another film: say so; my copy is the wrong one now.
  const title = view?.title ?? null;
  const shownTitle = useRef(title);
  useEffect(() => {
    if (title === null || over) return;
    if (shownTitle.current !== null && shownTitle.current !== title) setNote({ kind: 'switched', to: title });
    shownTitle.current = title;
  }, [title, over]);
  useEffect(() => {
    if (mode !== 'local' || !mine || fingerprintKey === null || mine.key === fingerprintKey) return;
    setMine(null);
    keepOwnCopy(shareId, null);
    setMode(canStream ? 'stream' : null);
  }, [fingerprintKey, mine, mode, canStream, shareId]);
  useEffect(() => {
    if (note?.kind !== 'switched') return;
    const timer = window.setTimeout(() => setNote(null), SWITCHED_MS);
    return () => window.clearTimeout(timer);
  }, [note]);

  useLocalSync({ element, state: view?.state ?? null, clock, enabled: mode === 'local' && mine !== null });

  const stream = snapshot.streams.get(shareId) ?? null;
  const picture = !over && (mode === 'local' ? mine !== null : stream !== null);

  // How long there has been no picture; another reason starts afresh.
  const lost = view?.lost ?? false;
  const [since, setSince] = useState(() => Date.now());
  const [patient, setPatient] = useState(true);
  useEffect(() => {
    setSince(Date.now());
    setPatient(true);
  }, [picture, lost, title]);
  const seconds = Math.max(0, Math.floor((Date.now() - since) / 1000));
  const waitedLong = !picture && seconds >= PATIENCE_S;
  useEffect(() => {
    if (waitedLong) setPatient(false);
  }, [waitedLong]);

  // The running numbers. (My own copy is told the time by every state that arrives.)
  const ticking = !over && (mode !== 'local' || lost);
  useEffect(() => {
    if (!ticking) return;
    const timer = window.setInterval(() => setTick((value) => value + 1), 500);
    return () => window.clearInterval(timer);
  }, [ticking]);

  // Their media time right now, by the shared clock. With them gone nobody
  // knows: the last that was heard, unless my own copy plays on from it.
  const stateRef = useRef(view?.state ?? null);
  stateRef.current = view?.state ?? null;
  const stopped = over || (lost && mode !== 'local');
  const stoppedRef = useRef(stopped);
  stoppedRef.current = stopped;
  const mediaTime = useCallback(() => {
    const state = stateRef.current;
    if (!state) return null;
    if (stoppedRef.current || !state.playing) return Math.max(0, state.t);
    const remoteNow = clock.remoteNow(Date.now()) ?? state.at;
    return Math.max(0, state.t + ((remoteNow - state.at) / 1000) * state.rate);
  }, [clock]);
  const time = mediaTime();
  const duration = view?.duration ?? null;
  const playing = (view?.state?.playing ?? false) && !stopped;
  const remote = useMemo(() => (time === null ? null : { time: duration === null ? time : Math.min(time, duration), duration, playing }), [time, duration, playing]);

  // No film, no player to say that its controls are up.
  const onChrome = useRef(props.stage.onChromeChange);
  onChrome.current = props.stage.onChromeChange;
  useEffect(() => {
    if (over) onChrome.current(true);
  }, [over]);

  if (over) {
    return (
      <div className='wt-share'>
        <div className='wt-share-wait' data-wt='share-over'>
          <PositionCard kicker='This showing has ended' film={title ?? shownTitle.current ?? 'A film'}>
            <p className='wt-poscard-say' role='status'>
              {endingWords(endingOf(view, props.sharerLeft), view?.sharerName ?? '')}
            </p>
            {remote && <Position label='It was at' {...remote} />}
          </PositionCard>
          <div className='wt-waiting'>
            <div className='wt-waiting-acts'>
              <Button variant='gold' data-wt='share-back' onClick={props.onBack.run}>
                {props.onBack.label}
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const name = view.sharerName;
  const useCopy = async (file: File) => {
    if (checking) return;
    if (!view.fingerprint || fingerprintKey === null) {
      setNote({ kind: 'early' });
      return;
    }
    setNote({ kind: 'checking', file: file.name });
    try {
      if (!(await matchesShare(file, view.fingerprint))) {
        setNote({ kind: 'different', file: file.name });
        return;
      }
      setMine({ file, key: fingerprintKey });
      setMode('local');
      setNote(null);
    } catch (error) {
      setNote({ kind: 'unreadable', file: file.name, why: error instanceof Error ? error.message : String(error) });
    }
  };
  /** The copy I have, or the way to pick one. (The picker needs the click.) */
  const playMine = () => {
    if (mine && mine.key === fingerprintKey) setMode('local');
    else if (found) void useCopy(found.file);
    else void pickOneVideo().then((file) => file && useCopy(file));
  };
  const pickMine = () => void pickOneVideo().then((file) => file && useCopy(file));
  const again = () => {
    setSince(Date.now());
    if (canStream) shares.reconnectStream(shareId);
    else retryLink();
  };

  const wait = streamWait({ name, lost, streamable: view.streamable, canStream, link: getLinkStatus(view.sharer), seconds });
  // With the sharer out of reach the remote would move nothing.
  const drives = hasControl && !lost;
  const onCommand = drives ? (command: Parameters<ShareController['sendControl']>[1]) => shares.sendControl(shareId, command) : undefined;

  const from = mode === 'local' ? 'copy' : view.streamable ? 'stream' : null;
  const sources = (
    <SourceSwitch
      from={from}
      // From my own copy the way back is always open: it leads to the wait.
      streamOff={!canStream && (mode !== 'local' || !view.streamable)}
      streamNote={stream !== null && mode !== 'local' ? null : !view.streamable ? 'not from their browser' : mode === 'local' && canStream ? null : lost ? 'lost' : 'trying'}
      onReconnect={mode === 'stream' && stream ? reconnect : null}
      onStream={() => {
        if (mode === 'stream') return reconnect();
        chooseStream();
        setMode(canStream ? 'stream' : null);
      }}
      onCopy={() => mode !== 'local' && playMine()}
    />
  );

  const words = note && noteWords(note, { name, title: view.title });
  const noteSlip = note && words && (
    <NightSlip
      hook={`note-${note.kind}`}
      strong={words.strong}
      text={words.text}
      alert={words.bad}
      busy={note.kind === 'checking'}
      onDismiss={note.kind === 'checking' ? undefined : () => setNote(null)}
    >
      {note.kind === 'switched' && picture && (
        <Button variant='act-dark' data-wt='use-copy' className='wt-waiting-act' onClick={playMine}>
          Have it? Use my copy
        </Button>
      )}
      {(note.kind === 'different' || note.kind === 'unreadable') && picture && (
        <Button variant='act-dark' data-wt='pick-another-copy' className='wt-waiting-act' onClick={pickMine}>
          Pick another file…
        </Button>
      )}
    </NightSlip>
  );

  const player = {
    active: true,
    volume: props.volume,
    muted: props.muted,
    onVolumeChange: props.onVolumeChange,
    controls: drives ? 'remote' : 'locked',
    barSlots: {
      left: (
        <>
          {!narrow && sources}
          {props.remote}
        </>
      ),
      right: props.saveCopy,
    },
    sharerName: name,
    onCommand,
    remote,
    onElement: setElement,
    ...props.stage,
    // Nothing plays here: no reason for the bar to go.
    keepChrome: props.stage.keepChrome || !picture,
  } as const;

  return (
    <div
      className='wt-share'
      data-picture={picture || undefined}
      // Keys pressed on what lies over the film are not the player's.
      onKeyDown={(event) => {
        if ((event.target as Element).closest('.wt-share-wait, .wt-share-head') && playerKey(event)) event.stopPropagation();
      }}
    >
      {mode === 'local' && mine ? (
        <VideoPlayer key='copy' file={mine.file} {...player} />
      ) : (
        <VideoPlayer key='stream' stream={stream} remoteSubtitles={props.remoteSubtitles} mediaTime={mediaTime} {...player} />
      )}
      {!picture && (
        <div className='wt-share-wait'>
          <PositionCard kicker={`${name} is showing`} film={view.title}>
            {remote ? (
              <Position label={lost ? 'Last heard at' : 'Their position'} {...remote} state={lost ? undefined : playing ? 'Playing' : 'Paused'} />
            ) : (
              <p className='wt-poscard-say'>Waiting to hear where they are.</p>
            )}
          </PositionCard>
          <WaitingBlock
            wait={wait}
            seconds={seconds}
            found={found && { file: found.file, inLibrary: found.kind === 'file' }}
            checking={checking}
            onPlayMine={playMine}
            onAgain={wait.trying && wait.kind !== 'lost' && !patient ? again : null}
            news={note && note.kind !== 'switched' ? noteSlip : null}
          >
            {note?.kind === 'switched' && noteSlip}
          </WaitingBlock>
        </div>
      )}
      {picture && (
        <div className='wt-share-head'>
          {lost && <NightSlip hook='share-lost' strong={`Lost contact with ${name}.`} text='Your copy plays on; waiting for them to come back.' />}
          {noteSlip ??
            (found && !declined && mode !== 'local' && (
              <NightSlip hook='copy-found' strong='You have this film yourself.' text={`Your copy plays in its full quality, in time with ${name}.`} hidden={!props.shown}>
                <Button variant='act-dark' data-wt='use-copy' className='wt-waiting-act' onClick={playMine}>
                  Use my copy
                </Button>
                <Button
                  variant='act-dark'
                  data-wt='keep-streaming'
                  className='wt-waiting-act'
                  onClick={() => {
                    chooseStream();
                    setDeclined(true);
                  }}
                >
                  Keep streaming
                </Button>
              </NightSlip>
            ))}
        </div>
      )}
      {narrow && (
        <div className='wt-share-top' data-shown={props.shown || !picture} inert={!props.shown && picture}>
          {sources}
        </div>
      )}
    </div>
  );
}

export { ShareTab };
