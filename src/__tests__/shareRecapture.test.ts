/**
 * Stream track lifecycle on the sharer, with mocked media: Chrome stops every
 * captureStream() track when the element fires 'ended' and makes new ones only
 * on the next loadedmetadata. A seek or play after the end must swap in a
 * fresh track (else viewers freeze on the last frame), and a viewer who
 * subscribes after the end must never get the dead track.
 */
import { describe, expect, it, vi } from 'vitest';
import { createEphemeralIdentity, createMemoryNetwork, RoomSession } from '@theclearsky/easy-peer-room';
import { ShareController } from '../share/shareController';

type FakeTrack = { kind: string; id: string; readyState: 'live' | 'ended'; contentHint: string; stop(): void };
let trackCount = 0;
function fakeTrack(kind: string): FakeTrack {
  trackCount += 1;
  const track: FakeTrack = {
    kind,
    id: `${kind}-${trackCount}`,
    readyState: 'live',
    contentHint: '',
    stop() {
      track.readyState = 'ended';
    },
  };
  return track;
}

class FakeMediaStream {
  tracks: FakeTrack[];
  constructor(tracks: FakeTrack[] = []) {
    this.tracks = [...tracks];
  }
  getTracks() {
    return [...this.tracks];
  }
  getVideoTracks() {
    return this.tracks.filter((t) => t.kind === 'video');
  }
  addTrack(track: FakeTrack) {
    this.tracks.push(track);
  }
  removeTrack(track: FakeTrack) {
    this.tracks = this.tracks.filter((t) => t !== track);
  }
}
vi.stubGlobal('MediaStream', FakeMediaStream);
vi.mock('../player/audioRouting', () => ({
  audioRouteFor: () => ({ context: null, setVolume() {}, streamTrack: () => fakeTrack('audio') }),
}));

async function until(check: () => boolean, label: string, ms = 3000) {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error(`timed out waiting for: ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

/** A capturable video that behaves like Chrome's on 'ended'. */
function capturableVideo() {
  const listeners = new Map<string, Set<() => void>>();
  const captured: FakeTrack[] = [];
  const video = {
    paused: true,
    ended: false,
    currentTime: 0,
    playbackRate: 1,
    readyState: 4,
    duration: 60,
    videoHeight: 720,
    addEventListener(name: string, listener: () => void) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name)!.add(listener);
    },
    removeEventListener(name: string, listener: () => void) {
      listeners.get(name)?.delete(listener);
    },
    fire(name: string) {
      if (name === 'ended') captured.forEach((t) => t.stop()); // Chrome's HTMLMediaElementCapture
      listeners.get(name)?.forEach((listener) => listener());
    },
    captureStream() {
      const track = fakeTrack('video');
      captured.push(track);
      return new FakeMediaStream([track]);
    },
  };
  return video;
}

function fakeMedia() {
  const added: { stream: FakeMediaStream; target: string; videoTrack: FakeTrack | undefined }[] = [];
  const replaced: [FakeTrack, FakeTrack][] = [];
  return {
    added,
    replaced,
    media: {
      onPeerStream: null,
      addStream(stream: FakeMediaStream, options: { target: string }) {
        added.push({ stream, target: options.target, videoTrack: stream.getVideoTracks()[0] });
        return [Promise.resolve()];
      },
      replaceTrack(oldTrack: FakeTrack, newTrack: FakeTrack) {
        replaced.push([oldTrack, newTrack]);
        return [Promise.resolve()];
      },
      removeStream() {},
      getPeers: () => ({}),
    },
  };
}

async function room() {
  const network = createMemoryNetwork();
  const make = async (name: string) => {
    const identity = await createEphemeralIdentity();
    const session = new RoomSession({ identity, join: network.join, name, handshakeTimeoutMs: 2000 });
    return { session, id: identity.memberId, shares: new ShareController(session) };
  };
  const deepak = await make('Deepak');
  const asha = await make('Asha');
  const code = await deepak.session.create();
  await asha.session.join(code);
  await until(() => deepak.session.getSnapshot().requests.length === 1, 'request');
  await deepak.session.approve(asha.id);
  await until(() => asha.session.getSnapshot().online.size === 2, 'Asha in');
  // The memory network has no WebRTC: give the sharer a mocked media room.
  const mocked = fakeMedia();
  Object.defineProperty(deepak.shares, 'media', { get: () => mocked.media });
  return { deepak, asha, mocked };
}

describe('stream track after the end of the video', () => {
  it('a seek after the end swaps in a live track for every viewer', async () => {
    const { deepak, asha, mocked } = await room();
    const video = capturableVideo();
    const shareId = deepak.shares.startShare({ tabId: 'file:x', title: 'film.mp4', element: video as unknown as HTMLVideoElement, file: null })!;
    await until(() => asha.shares.getSnapshot().shares[0]?.streamable === true, 'streamable share seen');
    asha.shares.watchStream(shareId);
    await until(() => mocked.added.length === 1, 'stream sent to Asha');
    const first = mocked.added[0].videoTrack!;
    expect(first.readyState).toBe('live');

    // Seeking while the track is live changes nothing.
    video.fire('seeking');
    expect(mocked.replaced).toHaveLength(0);

    // Plays to the end: Chrome stops the captured track.
    video.ended = true;
    video.fire('ended');
    expect(first.readyState).toBe('ended');

    // The controller seeks back: a fresh, live track replaces the dead one.
    video.ended = false;
    video.fire('seeking');
    expect(mocked.replaced).toHaveLength(1);
    const [oldTrack, fresh] = mocked.replaced[0];
    expect(oldTrack).toBe(first);
    expect(fresh.readyState).toBe('live');
    expect(mocked.added[0].stream.getVideoTracks()).toEqual([fresh]);

    // 'play' right after does not swap again (the track is live now).
    video.fire('play');
    expect(mocked.replaced).toHaveLength(1);
  });

  it('play() after the end (no seek event) also revives the track', async () => {
    const { deepak, asha, mocked } = await room();
    const video = capturableVideo();
    const shareId = deepak.shares.startShare({ tabId: 'file:x', title: 'film.mp4', element: video as unknown as HTMLVideoElement, file: null })!;
    await until(() => asha.shares.getSnapshot().shares[0]?.streamable === true, 'share seen');
    asha.shares.watchStream(shareId);
    await until(() => mocked.added.length === 1, 'stream sent');
    video.fire('ended');
    video.fire('play');
    expect(mocked.replaced).toHaveLength(1);
    expect(mocked.replaced[0][1].readyState).toBe('live');
  });

  it('a viewer who subscribes after the end gets a live track, not the dead one', async () => {
    const { deepak, asha, mocked } = await room();
    const video = capturableVideo();
    const shareId = deepak.shares.startShare({ tabId: 'file:x', title: 'film.mp4', element: video as unknown as HTMLVideoElement, file: null })!;
    await until(() => asha.shares.getSnapshot().shares[0]?.streamable === true, 'share seen');
    video.fire('ended');
    asha.shares.watchStream(shareId);
    await until(() => mocked.added.length === 1, 'stream sent');
    expect(mocked.added[0].videoTrack?.readyState).toBe('live');
  });
});

describe('a film shown before its header was read', () => {
  it('is captured as soon as it has a picture', async () => {
    const { deepak, asha, mocked } = await room();
    const video = capturableVideo();
    const capture = video.captureStream;
    // What Chrome gives for an element that knows nothing about its film yet.
    video.readyState = 0;
    video.captureStream = () => new FakeMediaStream();
    const shareId = deepak.shares.startShare({ tabId: 'file:x', title: 'film.mp4', element: video as unknown as HTMLVideoElement, file: null })!;
    video.readyState = 1;
    video.captureStream = capture;
    video.fire('loadedmetadata');
    await until(() => asha.shares.getSnapshot().shares[0]?.streamable === true, 'share seen');
    asha.shares.watchStream(shareId);
    await until(() => mocked.added.length === 1, 'stream sent');
    expect(mocked.added[0].videoTrack?.readyState).toBe('live');
  });
});

describe('another film in the place of the one that is shown', () => {
  it('whoever is watching stays on the stream, and gets its picture and its sound', async () => {
    const { deepak, asha, mocked } = await room();
    const first = capturableVideo();
    const shareId = deepak.shares.startShare({ tabId: 'file:a', title: 'a.mp4', element: first as unknown as HTMLVideoElement, file: null })!;
    await until(() => asha.shares.getSnapshot().shares[0]?.streamable === true, 'share seen');
    asha.shares.watchStream(shareId);
    await until(() => mocked.added.length === 1, 'stream sent');
    const [picture, sound] = mocked.added[0].stream.getTracks();

    // Its player has no film yet, as any new player.
    const second = capturableVideo();
    const capture = second.captureStream;
    second.readyState = 0;
    second.captureStream = () => new FakeMediaStream();
    deepak.shares.retargetShare(shareId, 'file:b');
    deepak.shares.updateSource(shareId, second as unknown as HTMLVideoElement, null, 'b.mp4');
    second.readyState = 1;
    second.captureStream = capture;
    second.fire('loadedmetadata');

    await until(() => asha.shares.getSnapshot().shares[0]?.title === 'b.mp4', 'Asha hears of it');
    expect(deepak.shares.getSnapshot().mine).toMatchObject([{ shareId, tabId: 'file:b', title: 'b.mp4', streamViewers: 1 }]);
    expect(mocked.added).toHaveLength(1);
    expect(mocked.replaced.map(([old]) => old)).toEqual([sound, picture]);
    const now = mocked.added[0].stream.getTracks();
    expect(now.map((track) => track.kind).sort()).toEqual(['audio', 'video']);
    expect(now).not.toContain(picture);
    expect(now).not.toContain(sound);
    expect(now.every((track) => track.readyState === 'live')).toBe(true);
  });
});
