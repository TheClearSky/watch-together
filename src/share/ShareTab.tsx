import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { FileLibrary } from '@theclearsky/easy-folder-management-ui';
import { EmptyState } from '@theclearsky/easy-folder-management-ui/ui';
import { pickOneVideo } from '../library/openedFiles';
import type { OpenedFiles } from '../library/openedFiles';
import { formatTime, VideoPlayer } from '../player/VideoPlayer';
import type { SubtitlePayload, VideoPlayerProps } from '../player/VideoPlayer';
import type { LocalCopy } from './findLocalCopy';
import { findLocalCopy, matchesShare } from './findLocalCopy';
import { useLocalSync } from './localSync';
import type { ShareController } from './shareController';
import { Icon } from '../ui';
import type { LinkStatus } from '@theclearsky/easy-peer-room';
import { getLinkStatus, linkStatusVersion, subscribeLinkStatus } from '@theclearsky/easy-peer-room';

/**
 * Someone else's shared tab, as I watch it (Q2: stream OR my own copy).
 *
 *  - STREAM: the sharer's video arrives live; nothing needed on my side.
 *  - MY COPY: I play my own identical file, kept in time (localSync).
 *
 * When my library or opened files hold the same file (same size and sampled
 * hash), a banner SUGGESTS switching (Q7: "suggest switching to local copy if
 * hashes match") — it never switches on its own. I can also pick a file by
 * hand; a different file is refused with a clear message.
 */

type ShareTabProps = {
  shareId: string;
  shares: ShareController;
  library: FileLibrary;
  openedFiles: OpenedFiles;
  volume: number;
  muted: boolean;
  onVolumeChange(volume: number, muted: boolean): void;
  /** Toolbar content added by the app (Download button). */
  extraControls?: React.ReactNode;
  /** The sharer's embedded subtitles (stream mode has no file to read). */
  remoteSubtitles?: SubtitlePayload | null;
  /** Ask the sharer for them (called once the stream is watched). */
  onRequestSubtitles?(): void;
  /** The player's part in the stage: the fold, fullscreen, the subtitles' room. */
  stage: Required<Pick<VideoPlayerProps, 'onChromeChange' | 'keepChrome' | 'fullscreenTarget' | 'subtitleLift'>>;
  /** The controls are up; this bar comes and goes with them, over the film. */
  shown: boolean;
};

/** Why the Stream button is off, in plain words (null = it isn't).
 *  `trying`: the room is still working on a direct connection, which is
 *  ALWAYS the case unless the sharer's browser can't stream at all. Even when
 *  the rescue planner calls the two networks hopeless, the normal connection
 *  keeps retrying in the background and often gets through (field report: the
 *  phone was told "no direct path" and then started streaming), so the words
 *  never sound final there. */
function streamBlockedReason(name: string, streamable: boolean, canStream: boolean, link: LinkStatus | null): { text: string; trying: boolean } | null {
  if (canStream) return null;
  if (!streamable) return { text: `${name}'s browser can't stream. Play your own copy; it stays in sync.`, trying: false };
  const tail = 'The stream starts by itself once connected. Meanwhile, you can play your own copy; it stays in sync.';
  if (link?.state === 'failed') {
    const odds = link.feasible === false ? ' Your two networks make this hard, so it may take a while or not work.' : '';
    return { text: `Still trying to connect to ${name} for the stream; it keeps retrying in the background.${odds} ${tail}`, trying: true };
  }
  return { text: `Trying to connect to ${name} for the stream… (on mobile data and public wifi this can take up to a minute). ${tail}`, trying: true };
}

/** A small spinning ring: "still working on it". */
function Spinner() {
  return <span aria-hidden className='inline-block size-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent align-[-2px]' />;
}

/** The blocked reason with a spinner while it is still trying. */
function BlockedText({ blocked }: { blocked: { text: string; trying: boolean } }) {
  return (
    <span className='inline-flex items-start gap-2 text-left'>
      {blocked.trying && <Spinner />}
      <span>{blocked.text}</span>
    </span>
  );
}

/** How long stream mode waits for a stream before offering to retry. */
const STREAM_PATIENCE_MS = 8_000;

const BAR_BUTTON =
  'cursor-pointer rounded px-3 py-1.5 text-[13px] hover:bg-white/10 disabled:cursor-default disabled:opacity-40 pointer-coarse:py-2.5 pointer-coarse:text-[15px]';

function ShareTab(props: ShareTabProps) {
  const { shareId, shares } = props;
  const snapshot = useSyncExternalStore(shares.subscribe, shares.getSnapshot);
  const view = snapshot.shares.find((share) => share.shareId === shareId) ?? shares.view(shareId);
  const [mode, setMode] = useState<'stream' | 'local' | null>(null);
  const [localFile, setLocalFile] = useState<File | null>(null);
  const [suggestion, setSuggestion] = useState<LocalCopy | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // Reading a picked file to compare it (the review's UI-10): one at a time.
  const [checking, setChecking] = useState(false);
  const [element, setElement] = useState<HTMLVideoElement | null>(null);
  const [tick, setTick] = useState(0);
  /** Since when stream mode has had no stream (null: it has one). */
  const [missingSince, setMissingSince] = useState<number | null>(null);
  const clock = shares.clock(shareId);
  const hasControl = shares.hasControl(shareId);
  // Streaming needs a DIRECT connection to the sharer; over the relay bus only
  // "My copy" works. `tick` re-reads it as the connection settles.
  const canStream = shares.canStreamFrom(shareId);
  void tick;
  useSyncExternalStore(subscribeLinkStatus, linkStatusVersion);
  const blocked = view ? streamBlockedReason(view.sharerName, view.streamable, canStream, getLinkStatus(view.sharer)) : null;

  // Default mode: stream when we actually can; otherwise ask for a copy.
  useEffect(() => {
    if (mode === null && view && !view.ended) setMode(canStream ? 'stream' : null);
  }, [mode, view, canStream]);

  // Stream mode has no file to read subtitles from: ask the sharer (again
  // after a reconnect, and when the share moves to another video — the
  // relay pushes those itself once asked).
  const requestSubtitles = useRef(props.onRequestSubtitles);
  requestSubtitles.current = props.onRequestSubtitles;
  useEffect(() => {
    if (mode === 'stream' && view && !view.lost && !view.ended) requestSubtitles.current?.();
  }, [mode, view?.lost, view?.ended, view?.sharer, view]);

  useEffect(() => {
    if (mode === 'stream') shares.watchStream(shareId);
    else shares.stopStream(shareId);
    if (mode) shares.startClock(shareId);
  }, [mode, shareId, shares]);

  useEffect(
    () => () => {
      shares.stopStream(shareId);
      shares.stopClock(shareId);
    },
    [shareId, shares],
  );

  // Look for my own copy once the fingerprint is known (and again if the
  // sharer moves to another file).
  const fingerprintKey = view?.fingerprint ? `${view.fingerprint.size}:${view.fingerprint.sampleHash}` : null;
  useEffect(() => {
    setSuggestion(null);
    if (!view?.fingerprint) return;
    let cancelled = false;
    void findLocalCopy(view.fingerprint, { openedFiles: props.openedFiles, library: props.library }).then((copy) => {
      if (!cancelled) setSuggestion(copy);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the fingerprint
  }, [fingerprintKey]);

  // The sharer's file changed: my copy is the wrong one now.
  useEffect(() => {
    if (mode === 'local' && localFile && view?.fingerprint && localFile.size !== view.fingerprint.size) {
      setLocalFile(null);
      setMode(canStream ? 'stream' : null);
      setMessage(`${view.sharerName} switched to “${view.title}”.`);
    }
  }, [view?.fingerprint, localFile, mode, view]);

  useLocalSync({ element, state: view?.state ?? null, clock, enabled: mode === 'local' && !!localFile });

  const hasStream = snapshot.streams.has(shareId);
  useEffect(() => {
    setMissingSince(mode === 'stream' && !hasStream ? Date.now() : null);
  }, [mode, hasStream]);

  // A ticking clock for the live time shown over a stream.
  useEffect(() => {
    if (mode !== 'stream') return;
    const timer = window.setInterval(() => setTick((value) => value + 1), 500);
    return () => window.clearInterval(timer);
  }, [mode]);

  const remote = useMemo(() => {
    const state = view?.state;
    if (!state) return null;
    const remoteNow = clock.remoteNow(Date.now()) ?? state.at;
    const time = state.playing ? state.t + ((remoteNow - state.at) / 1000) * state.rate : state.t;
    return { time: Math.max(0, time), duration: view?.duration ?? null, playing: state.playing };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `tick` re-evaluates the live time
  }, [view?.state, view?.duration, tick, clock]);

  // The sharer's media time right now, from the synced clock (exact, not
  // the half-second display tick) — stream subtitles follow it.
  const stateRef = useRef(view?.state ?? null);
  stateRef.current = view?.state ?? null;
  const mediaTime = useMemo(
    () => () => {
      const state = stateRef.current;
      if (!state) return null;
      const remoteNow = clock.remoteNow(Date.now()) ?? state.at;
      return Math.max(0, state.playing ? state.t + ((remoteNow - state.at) / 1000) * state.rate : state.t);
    },
    [clock],
  );

  // No player, nobody to say that its controls are up.
  const picture = mode === 'stream' || (mode === 'local' && localFile !== null);
  const onChrome = useRef(props.stage.onChromeChange);
  onChrome.current = props.stage.onChromeChange;
  const over = !view || view.ended || !picture;
  useEffect(() => {
    if (over) onChrome.current(true);
  }, [over]);

  if (!view || view.ended) {
    return (
      <EmptyState
        icon={<Icon name='projector' size={24} />}
        title={view ? `${view.sharerName} stopped sharing “${view.title}”` : 'This share has ended'}
        rows={[{ label: 'Close this tab when you are done', hint: 'in the menu on the title' }]}
      />
    );
  }

  const useCopy = async (file: File) => {
    if (checking) return;
    if (!view.fingerprint) {
      setMessage('Still checking the shared file — try again in a moment.');
      return;
    }
    setChecking(true);
    setMessage(`Checking “${file.name}”…`);
    try {
      if (!(await matchesShare(file, view.fingerprint))) {
        setMessage(`“${file.name}” is not the same file as “${view.title}” (different size or contents).`);
        return;
      }
      setLocalFile(file);
      setMode('local');
      setMessage(null);
    } catch (error) {
      setMessage(`Couldn’t read “${file.name}”: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setChecking(false);
    }
  };

  const stream = snapshot.streams.get(shareId) ?? null;
  const waitedLong = mode === 'stream' && !stream && missingSince !== null && Date.now() - missingSince > STREAM_PATIENCE_MS;
  const controls = hasControl ? 'remote' : 'locked';
  const onCommand = hasControl ? (command: Parameters<ShareController['sendControl']>[1]) => shares.sendControl(shareId, command) : undefined;

  const bar = (
    <div className='flex flex-wrap items-center gap-1 border-b border-secondary-dark-gray bg-secondary-black px-2 py-1 text-[12px] pointer-coarse:text-[14px]'>
      <span className='px-1 text-primary-light-gray'>
        <Icon name='projector' size={14} /> <strong className='text-primary-white'>{view.sharerName}</strong> · {view.title}
        {view.lost && <span className='ml-2 text-status-warning'>connection lost — waiting…</span>}
      </span>
      <span className='flex-1' />
      <span className='flex items-center gap-1 rounded bg-primary-black p-0.5' role='radiogroup' aria-label='Source' data-wt='source'>
        <button
          type='button'
          role='radio'
          data-wt='source-stream'
          aria-checked={mode === 'stream'}
          disabled={!canStream}
          title={blocked?.text ?? 'Watch the sharer’s live stream'}
          className={`${BAR_BUTTON} ${mode === 'stream' ? 'bg-primary-dark-gray text-primary-white' : 'text-primary-light-gray'}`}
          onClick={() => (mode === 'stream' ? shares.reconnectStream(shareId) : setMode('stream'))}
        >
          {blocked?.trying && <Spinner />} Stream
        </button>
        <button
          type='button'
          role='radio'
          data-wt='source-copy'
          aria-checked={mode === 'local'}
          className={`${BAR_BUTTON} ${mode === 'local' ? 'bg-primary-dark-gray text-primary-white' : 'text-primary-light-gray'}`}
          onClick={() => {
            if (localFile) setMode('local');
            else if (suggestion) void useCopy(suggestion.file);
            else void pickOneVideo().then((file) => file && useCopy(file));
          }}
        >
          My copy
        </button>
      </span>
      {!hasControl && !snapshot.controlPending.has(shareId) && (
        <button
          type='button'
          data-wt='ask-control'
          className={BAR_BUTTON}
          disabled={view.controller !== null && view.controller !== shares.myId}
          title={view.controller !== null && view.controller !== shares.myId ? 'Someone else has control' : undefined}
          onClick={() => shares.requestControl(shareId)}
        >
          <Icon name='hand' size={14} /> Ask for control
        </button>
      )}
      {!hasControl && snapshot.controlPending.has(shareId) && (
        <span className='flex items-center gap-1 px-2 text-primary-light-gray'>
          Asked for control…
          <button type='button' data-wt='ask-cancel' className={BAR_BUTTON} onClick={() => shares.cancelControlRequest(shareId)}>
            Cancel
          </button>
        </span>
      )}
      {!hasControl && !snapshot.controlPending.has(shareId) && snapshot.controlNotes.get(shareId) && (
        <span role='status' className='flex items-center gap-1 px-2 text-status-errored'>
          {snapshot.controlNotes.get(shareId)}
          <button type='button' className={BAR_BUTTON} aria-label='Dismiss' onClick={() => shares.clearControlNote(shareId)}>
            <Icon name='close' size={14} label='Dismiss' />
          </button>
        </span>
      )}
      {hasControl && <span data-wt='has-control' className='px-2 text-status-completed'>You have control</span>}
      {mode === 'stream' && (
        <button type='button' data-wt='reconnect' className={BAR_BUTTON} title='Ask for a fresh stream' onClick={() => shares.reconnectStream(shareId)}>
          <Icon name='retry' size={14} /> Reconnect
        </button>
      )}
      {props.extraControls}
    </div>
  );

  return (
    <div className='relative h-full min-h-0'>
      <div className='wt-share-top' data-shown={props.shown} inert={!props.shown}>
      {bar}
      {suggestion && mode !== 'local' && (
        <div data-wt='copy-found' className='flex flex-wrap items-center gap-2 bg-accent/15 px-3 py-2 text-[13px] pointer-coarse:text-[15px]'>
          <span className='flex-1'>
            You have this video{suggestion.kind === 'file' ? ' in your library' : ''} — play your own copy in original
            quality, kept in sync with {view.sharerName}?
          </span>
          <button type='button' data-wt='use-copy' className={`${BAR_BUTTON} bg-accent text-primary-black`} onClick={() => void useCopy(suggestion.file)}>
            Use my copy
          </button>
          <button type='button' className={BAR_BUTTON} onClick={() => setSuggestion(null)}>
            Keep streaming
          </button>
        </div>
      )}
      {message && (
        <div className='flex items-center gap-2 bg-status-warning/10 px-3 py-2 text-[13px]'>
          <span className='flex-1'>{message}</span>
          <button type='button' className={BAR_BUTTON} onClick={() => setMessage(null)}>
            <Icon name='close' size={14} label='Dismiss' />
          </button>
        </div>
      )}
      </div>
      <div className='absolute inset-0'>
        {mode === 'stream' && (
          <VideoPlayer
            stream={stream}
            remoteSubtitles={props.remoteSubtitles}
            mediaTime={mediaTime}
            active
            volume={props.volume}
            muted={props.muted}
            onVolumeChange={props.onVolumeChange}
            controls={controls}
            sharerName={view.sharerName}
            onCommand={onCommand}
            remote={remote}
            onElement={setElement}
            {...props.stage}
          />
        )}
        {mode === 'local' && localFile && (
          <VideoPlayer
            file={localFile}
            active
            volume={props.volume}
            muted={props.muted}
            onVolumeChange={props.onVolumeChange}
            controls={controls}
            sharerName={view.sharerName}
            onCommand={onCommand}
            remote={remote}
            onElement={setElement}
            {...props.stage}
          />
        )}
        {mode === 'stream' && !stream && (
          <div className='absolute inset-x-0 top-1/3 flex flex-col items-center gap-2 px-4 text-center text-[14px] text-primary-light-gray'>
            <span role='status'>
              {view.lost
                ? `Lost the connection to ${view.sharerName} — waiting for them…`
                : !canStream
                  ? (blocked ? <BlockedText blocked={blocked} /> : `Trying to connect to ${view.sharerName} for the stream…`)
                  : `Connecting to ${view.sharerName}’s stream…`}
            </span>
            {waitedLong && (
              <span className='flex flex-wrap justify-center gap-2'>
                <button type='button' className={`${BAR_BUTTON} bg-accent text-primary-black`} onClick={() => shares.reconnectStream(shareId)}>
                  Try again
                </button>
                <button
                  type='button'
                  className={BAR_BUTTON}
                  onClick={() => {
                    if (suggestion) void useCopy(suggestion.file);
                    else void pickOneVideo().then((file) => file && useCopy(file));
                  }}
                >
                  Play my own copy instead
                </button>
              </span>
            )}
          </div>
        )}
        {mode === null && (
          <EmptyState
            icon={<Icon name='projector' size={24} />}
            title={`${view.sharerName} is sharing “${view.title}”`}
            rows={[
              ...(blocked ? [{ label: <BlockedText blocked={blocked} /> }] : []),
              {
                label: 'Play your own copy of this video',
                hint: suggestion ? 'found it on your device' : 'pick the file',
                onClick: () => {
                  if (suggestion) void useCopy(suggestion.file);
                  else void pickOneVideo().then((file) => file && useCopy(file));
                },
              },
              ...(view.state ? [{ label: 'Their position', hint: formatTime(view.state.t) }] : []),
            ]}
          />
        )}
      </div>
    </div>
  );
}

export { ShareTab, streamBlockedReason };
