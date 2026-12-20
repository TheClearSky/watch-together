import { createPlaybackSource, NativeSource } from '../player/engine';
import type { PlaybackSource } from '../player/engine';
import type { Size } from './filmBox';
import type { FilmFailure } from './filmFirst';

/** A film this browser can play, still open so a picture can be taken from it. */
type CheckedFilm = {
  size: Size;
  /** The frame at `at` seconds, or one a little further in when that one is black. Null when it takes too long. */
  picture(at: number): Promise<HTMLCanvasElement | null>;
  dispose(): void;
};

const PICTURE_PX = 1024;
const PICTURE_WAIT_MS = 1500;
/** Out of 255: a frame darker than this reads as black. */
const BLACK = 12;

/** Whether `name` happens on the video in time (false at once on an error). */
function happens(video: HTMLVideoElement, name: 'seeked' | 'loadeddata'): Promise<boolean> {
  return new Promise((resolve) => {
    const done = (ok: boolean) => {
      clearTimeout(timer);
      video.removeEventListener(name, yes);
      video.removeEventListener('error', no);
      resolve(ok);
    };
    const yes = () => done(true);
    const no = () => done(false);
    const timer = setTimeout(no, PICTURE_WAIT_MS);
    video.addEventListener(name, yes);
    video.addEventListener('error', no);
  });
}

function isBlack(frame: HTMLCanvasElement): boolean {
  const small = document.createElement('canvas');
  small.width = 32;
  small.height = 18;
  const context = small.getContext('2d', { willReadFrequently: true });
  if (!context) return false;
  context.drawImage(frame, 0, 0, small.width, small.height);
  const { data } = context.getImageData(0, 0, small.width, small.height);
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
  return sum / (data.length * 0.75) < BLACK;
}

/**
 * Opens the file the way the player will, out of sight, only as far as its
 * header: that is enough to know whether the browser has decoders for it.
 * Nothing here decides by time: a slow disk is not a broken film.
 */
async function checkFilm(file: File): Promise<CheckedFilm | FilmFailure> {
  const video = document.createElement('video');
  video.muted = true;
  video.preload = 'auto';
  video.playsInline = true;
  let source: PlaybackSource = await createPlaybackSource(file);
  const open = (next: PlaybackSource) => {
    source = next;
    video.src = next.url;
    next.attach(video);
  };
  /** The player falls back to the plain file too. */
  const orPlain = () => {
    if (source.kind !== 'mse') return false;
    source.dispose();
    open(new NativeSource(file));
    return true;
  };
  const dispose = () => {
    video.removeAttribute('src');
    video.load();
    source.dispose();
  };

  const failure = await new Promise<FilmFailure | null>((resolve) => {
    video.addEventListener('loadedmetadata', () => resolve(video.videoWidth > 0 ? null : { kind: 'unplayable', soundOnly: true }));
    video.addEventListener('error', () => {
      const error = video.error;
      if (!error || orPlain()) return;
      resolve(error.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED ? { kind: 'unplayable', soundOnly: false } : { kind: 'unreadable', message: error.message });
    });
    source.events.addEventListener('error', () => void orPlain());
    open(source);
  });
  if (failure) {
    dispose();
    return failure;
  }

  const size = { width: video.videoWidth, height: video.videoHeight };
  const frameAt = async (at: number): Promise<HTMLCanvasElement | null> => {
    if (at > 0) {
      const there = happens(video, 'seeked');
      video.currentTime = at;
      if (!(await there)) return null;
    } else if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA && !(await happens(video, 'loadeddata'))) return null;
    const frame = document.createElement('canvas');
    const scale = Math.min(1, PICTURE_PX / size.width);
    frame.width = Math.max(1, Math.round(size.width * scale));
    frame.height = Math.max(1, Math.round(size.height * scale));
    frame.getContext('2d')?.drawImage(video, 0, 0, frame.width, frame.height);
    return frame;
  };
  return {
    size,
    async picture(at) {
      const frame = await frameAt(at);
      if (!frame || !isBlack(frame) || !Number.isFinite(video.duration)) return frame;
      return (await frameAt(Math.min(video.duration * 0.9, at + Math.min(60, video.duration * 0.1)))) ?? frame;
    },
    dispose,
  };
}

export { checkFilm };
export type { CheckedFilm };
