/**
 * Local-copy mode: keep MY `<video>` (my own identical file) in step with the
 * sharer, four times a second, using the measured clock offset and the
 * sharer's last state (driftController.ts, thresholds from research R12).
 */
import { useEffect, useRef } from 'react';
import type { ClockEstimate } from '@theclearsky/easy-peer-room';
import { decideCorrection } from '../sync/driftController';
import type { Playback } from './protocol';

const TICK_MS = 250;
/** The seek lead starts here and learns this device's real seek time (s). */
const SEEK_LEAD_START = 0.15;
const SEEK_LEAD_MAX = 2;

function useLocalSync(input: {
  element: HTMLVideoElement | null;
  state: Playback | null;
  clock: ClockEstimate;
  enabled: boolean;
}): void {
  const latest = useRef(input);
  latest.current = input;
  const nudging = useRef(false);
  const lastSeekAt = useRef<number | undefined>(undefined);
  // How long a seek takes HERE (seek → playing again), smoothed: the target
  // leads by that much, and the cooldown starts when playback resumes. A
  // fixed 0.15 s lead left a slow phone re-seeking every 2 s (SYNC-9).
  const seekLead = useRef(SEEK_LEAD_START);
  const seekStartedAt = useRef<number | undefined>(undefined);

  useEffect(() => {
    const element = input.element;
    if (!element) return;
    const onPlaying = () => {
      const started = seekStartedAt.current;
      if (started === undefined) return;
      seekStartedAt.current = undefined;
      const took = (Date.now() - started) / 1000;
      seekLead.current = Math.min(SEEK_LEAD_MAX, Math.max(SEEK_LEAD_START, seekLead.current * 0.6 + took * 0.4));
      lastSeekAt.current = Date.now();
    };
    element.addEventListener('playing', onPlaying);
    return () => element.removeEventListener('playing', onPlaying);
  }, [input.element]);

  useEffect(() => {
    if (!input.enabled) return;
    const timer = window.setInterval(() => {
      const { element, state, clock } = latest.current;
      if (!element || !state || element.readyState < 1) return;
      const remoteNow = clock.remoteNow(Date.now()) ?? state.at; // no sample yet: assume no drift since `at`
      const correction = decideCorrection({
        sharer: state,
        remoteNow,
        position: element.currentTime,
        playing: !element.paused,
        duration: Number.isFinite(element.duration) ? element.duration : undefined,
        nudging: nudging.current,
        // Still waiting for the last seek to play (up to 5 s): no new seek.
        lastSeekAt: seekStartedAt.current !== undefined && Date.now() - seekStartedAt.current < 5000 ? Date.now() : lastSeekAt.current,
        localNow: Date.now(),
        tuning: { seekLead: seekLead.current },
      });
      switch (correction.kind) {
        case 'pause':
          element.pause();
          element.currentTime = correction.to;
          nudging.current = false;
          break;
        case 'play':
          element.currentTime = correction.to;
          element.playbackRate = correction.playbackRate;
          seekStartedAt.current = Date.now();
          lastSeekAt.current = Date.now();
          void element.play().catch(() => {});
          break;
        case 'seek':
          element.currentTime = correction.to;
          element.playbackRate = correction.playbackRate;
          seekStartedAt.current = Date.now();
          lastSeekAt.current = Date.now();
          nudging.current = false;
          break;
        case 'nudge':
          element.playbackRate = correction.playbackRate;
          nudging.current = true;
          break;
        case 'none':
          if (element.playbackRate !== correction.playbackRate) element.playbackRate = correction.playbackRate;
          nudging.current = false;
          break;
      }
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [input.enabled]);
}

export { useLocalSync };
