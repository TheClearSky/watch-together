import { useId, useLayoutEffect, useState } from 'react';
import type { RefObject } from 'react';
import { Button, Popover } from '../ui';
import { VolumeControl } from './PlayerBar';
import { popoverRoom } from './popoverRoom';
import { missingTracksNote, SPEEDS, speedReason, trackGroups } from './settingsModel';
import type { TrackChoice } from './settingsModel';

type PlayerSettingsProps = {
  id: string;
  open: boolean;
  onClose(): void;
  anchor: RefObject<HTMLElement | null>;
  bar: RefObject<HTMLElement | null>;
  /** The element that goes fullscreen, so the settings open inside it. */
  host: HTMLElement | null;
  speed: number;
  onSpeed(rate: number): void;
  locked: boolean;
  stream: boolean;
  /** Whose film this is; null when it is mine. */
  sharer: string | null;
  tracks: readonly TrackChoice[];
  track: string | null;
  onTrack(id: string | null): void;
  onLoadTrack(): void;
  /** 0 to 1 while the file's own subtitles are still being read. */
  reading: number | null;
  volume: number;
  muted: boolean;
  onVolume(volume: number, muted: boolean): void;
  fullscreenOnRotate: boolean;
  onFullscreenOnRotate(value: boolean): void;
  onNext?: () => void;
};

/** Paper set down over the bar: speed, subtitles, and on a phone my volume and the next file. */
function PlayerSettings(props: PlayerSettingsProps) {
  const { open, host, bar } = props;
  const speedNoteId = useId();
  const [room, setRoom] = useState<number | undefined>(undefined);
  useLayoutEffect(() => {
    if (!open || !host) return;
    const measure = () => {
      const top = bar.current?.getBoundingClientRect().top;
      const box = host.getBoundingClientRect();
      setRoom(popoverRoom(box.height, top === undefined ? 0 : box.bottom - top, bar.current?.offsetHeight ?? 0));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, [open, host, bar]);

  const why = speedReason(props);
  const note = missingTracksNote({ tracks: props.tracks.length, stream: props.stream, sharer: props.sharer });
  const option = (track: TrackChoice) => (
    <option key={track.id} value={track.id}>
      {track.label}
    </option>
  );
  return (
    <Popover
      id={props.id}
      open={open}
      onClose={props.onClose}
      anchor={props.anchor}
      edge={bar}
      align='end'
      container={host}
      label='Player settings'
      heading='Settings'
      className='wt-settings'
      style={{ maxHeight: room }}
    >
      <div className='wt-settings-body'>
        <div className='wt-settings-row wt-narrow-only'>
          <span className='wt-label'>My volume</span>
          <VolumeControl label='My volume' volume={props.volume} muted={props.muted} onVolume={props.onVolume} />
        </div>
        <label className='wt-settings-row'>
          <span className='wt-label'>Speed</span>
          <select
            className='wt-select'
            disabled={why !== null}
            aria-describedby={why ? speedNoteId : undefined}
            value={props.speed}
            onChange={(event) => props.onSpeed(Number(event.currentTarget.value))}
          >
            {SPEEDS.map((value) => (
              <option key={value} value={value}>
                {value}×
              </option>
            ))}
          </select>
        </label>
        {why && (
          <p id={speedNoteId} className='wt-settings-note'>
            {why}
          </p>
        )}
        <label className='wt-settings-row'>
          <span className='wt-label'>Subtitles</span>
          <select
            className='wt-select'
            data-wt='subtitle-track'
            aria-label='Subtitle track'
            value={props.track ?? ''}
            onChange={(event) => props.onTrack(event.currentTarget.value || null)}
          >
            <option value=''>Off</option>
            {trackGroups(props.tracks, props.sharer).map((group) =>
              group.heading === null ? (
                group.tracks.map(option)
              ) : (
                <optgroup key={group.heading} label={group.heading}>
                  {group.tracks.map(option)}
                </optgroup>
              ),
            )}
          </select>
        </label>
        {props.reading !== null && <p className='wt-settings-note'>Reading subtitles from the file… {Math.round(props.reading * 100)}%</p>}
        {note && <p className='wt-settings-note'>{note}</p>}
        <Button variant='act' className='wt-settings-act' onClick={props.onLoadTrack}>
          Load subtitle file (.srt, .vtt)…
        </Button>
        {props.onNext && (
          <Button variant='act' className='wt-settings-act wt-narrow-only' onClick={props.onNext}>
            Next file in the folder
          </Button>
        )}
        <label className='wt-settings-row'>
          <span className='wt-label'>Fullscreen when rotated</span>
          <input type='checkbox' className='wt-check' checked={props.fullscreenOnRotate} onChange={(event) => props.onFullscreenOnRotate(event.currentTarget.checked)} />
        </label>
      </div>
    </Popover>
  );
}

export { PlayerSettings };
export type { PlayerSettingsProps };
