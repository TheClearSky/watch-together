import { useEffect, useState } from 'react';
import type { Diag } from './diag';
import { createPlaybackSource, NativeSource } from './index';
import type { PlaybackSource } from './types';

/**
 * React seam over the playback engine. Given a File it resolves a PlaybackSource
 * (native or MSE), exposes its object URL for the <video>, and — if the MSE path
 * dispatches 'error' — transparently swaps in a NativeSource so the file still
 * plays (D-MSE-3a). `status` is 'probing' while the head is being read so the
 * player can show a Loading state instead of a blank gap (no first-paint delay
 * regression). The VideoPlayer renders `url` and calls `source.attach(el)`.
 */
export type PlaybackState = {
  url: string | null;
  kind: 'native' | 'mse' | null;
  source: PlaybackSource | null;
  status: 'idle' | 'probing' | 'ready';
};

export function usePlaybackSource(file: File | null, options: { enabled: boolean; onDiag?: Diag }): PlaybackState {
  const { enabled, onDiag } = options;
  const [state, setState] = useState<PlaybackState>({ url: null, kind: null, source: null, status: 'idle' });

  useEffect(() => {
    if (!file || !enabled) {
      setState({ url: null, kind: null, source: null, status: 'idle' });
      return;
    }
    let cancelled = false;
    let current: PlaybackSource | null = null;
    setState({ url: null, kind: null, source: null, status: 'probing' });

    const use = (source: PlaybackSource) => {
      current = source;
      setState({ url: source.url, kind: source.kind, source, status: 'ready' });
    };

    createPlaybackSource(file, { onDiag })
      .then((source) => {
        if (cancelled) return void source.dispose();
        source.events.addEventListener('error', () => {
          if (cancelled || source.kind !== 'mse' || current !== source) return;
          source.dispose(); // MSE gave up → fall back to the plain object URL
          use(new NativeSource(file));
        });
        use(source);
      })
      .catch(() => {
        if (!cancelled) use(new NativeSource(file)); // any unexpected error → native
      });

    return () => {
      cancelled = true;
      current?.dispose();
    };
  }, [file, enabled, onDiag]);

  return state;
}
