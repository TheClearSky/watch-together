import type { ComponentPropsWithRef, ReactNode, Ref } from 'react';
import { cx, Icon } from '../ui';
import type { IconName } from '../ui';
import { Range } from './Range';
import { formatClock, formatTime } from './time';

/** What the shell prints in the bar. `left` stands just before my own
 *  controls (subtitles, volume…); `right` is the far end, after fullscreen. */
type BarSlots = { left?: ReactNode; right?: ReactNode };

type PlayerBarProps = {
  barRef: Ref<HTMLDivElement>;
  visible: boolean;
  fullscreen: boolean;
  time: number;
  duration: number;
  playing: boolean;
  /** Who drives the film when I can't (null: I can). */
  lockedBy: string | null;
  live: boolean;
  volume: number;
  muted: boolean;
  /** null: the film has no subtitles to turn on. */
  subtitlesOn: boolean | null;
  settingsRef: Ref<HTMLButtonElement>;
  /** aria-haspopup / expanded / controls for the settings button. */
  settingsProps: ComponentPropsWithRef<'button'>;
  slots?: BarSlots;
  onWake(): void;
  onSeek(time: number): void;
  onSeekBy(delta: number): void;
  onToggle(): void;
  onVolume(volume: number, muted: boolean): void;
  onSubtitles(): void;
  onSettings(): void;
  onNext?: () => void;
  onFullscreen(): void;
};

type BarButtonProps = ComponentPropsWithRef<'button'> & { icon: IconName; label: string; on?: boolean };

/** An icon button on night: 36 px, 44 on a touch screen. */
function BarButton({ icon, label, on, className, ...rest }: BarButtonProps) {
  return (
    <button type='button' aria-label={label} className={cx('wt-bar-btn', on && 'wt-bar-btn--on', className)} {...rest}>
      <Icon name={icon} />
    </button>
  );
}

/** My volume: the speaker and its rule. */
function VolumeControl({ volume, muted, onVolume, label, className }: Pick<PlayerBarProps, 'volume' | 'muted' | 'onVolume'> & { label: string; className?: string }) {
  return (
    <span className={cx('wt-volume', className)}>
      <BarButton
        icon={muted || volume === 0 ? 'mute' : 'vol'}
        label={muted ? 'Unmute' : 'Mute'}
        data-wt={muted ? 'unmute' : 'mute'}
        title='Your volume only'
        onClick={() => onVolume(volume, !muted)}
      />
      <Range look='level' aria-label={label} max={1} step={0.01} value={muted ? 0 : volume} onChange={(event) => onVolume(Number(event.currentTarget.value), false)} />
    </span>
  );
}

/** The bar at the film's foot. It covers the film; it never resizes it. */
function PlayerBar(props: PlayerBarProps) {
  const { time, duration, playing, lockedBy, slots } = props;
  const known = Number.isFinite(duration);
  const clock = formatClock(time, duration);
  return (
    <div
      ref={props.barRef}
      data-wt='player-bar'
      className={cx('wt-bar', props.fullscreen && 'wt-bar--full')}
      data-shown={props.visible}
      onPointerDown={props.onWake}
      onFocus={props.onWake}
    >
      <Range
        look='seek'
        data-wt='seek'
        aria-label='Seek'
        aria-valuetext={known ? `${clock} of ${formatTime(duration)}` : undefined}
        max={known ? duration : 0}
        step={0.1}
        value={Math.min(time, known ? duration : time)}
        disabled={lockedBy !== null || !known}
        onChange={(event) => props.onSeek(Number(event.currentTarget.value))}
      />
      <div className='wt-bar-row'>
        {lockedBy !== null ? (
          <span className='wt-bar-lock' data-wt={playing ? 'pause' : 'play'} title={`${lockedBy} controls playback`}>
            <Icon name='lock' />
            <span className='wt-sr'>
              {lockedBy} controls playback. {playing ? 'Playing' : 'Paused'}.
            </span>
          </span>
        ) : (
          <>
            <BarButton icon={playing ? 'pause' : 'play'} label={playing ? 'Pause' : 'Play'} data-wt={playing ? 'pause' : 'play'} onClick={props.onToggle} />
            <BarButton icon='back10' label='Back 10 seconds' className='wt-wide-only' onClick={() => props.onSeekBy(-10)} />
            <BarButton icon='fwd10' label='Forward 10 seconds' className='wt-wide-only' onClick={() => props.onSeekBy(10)} />
          </>
        )}
        <span className='wt-bar-time'>
          {clock}
          <span className='wt-bar-length'> / {formatTime(duration)}</span>
        </span>
        {props.live && <span className='wt-bar-live'>LIVE</span>}
        <span className='wt-bar-gap' />
        {slots?.left}
        {props.subtitlesOn !== null && (
          <BarButton icon='cc' label='Subtitles' data-wt='subtitles' on={props.subtitlesOn} aria-pressed={props.subtitlesOn} onClick={props.onSubtitles} />
        )}
        <VolumeControl className='wt-wide-only' label='Volume (yours only)' volume={props.volume} muted={props.muted} onVolume={props.onVolume} />
        <BarButton ref={props.settingsRef} icon='sliders' label='Settings' data-wt='settings' {...props.settingsProps} onClick={props.onSettings} />
        {props.onNext && <BarButton icon='next' label='Next file' className='wt-wide-only' onClick={props.onNext} />}
        <BarButton
          icon='full'
          label={props.fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          data-wt={props.fullscreen ? 'fullscreen-exit' : 'fullscreen'}
          on={props.fullscreen}
          onClick={props.onFullscreen}
        />
        {slots?.right}
      </div>
    </div>
  );
}

export { PlayerBar, VolumeControl };
export type { BarSlots, PlayerBarProps };
