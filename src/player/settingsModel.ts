/** The words and groups in the player's settings. */

type TrackChoice = { id: string; label: string; from: 'mine' | 'sharer' };
type TrackGroup = { heading: string | null; tracks: TrackChoice[] };

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

const capital = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);

/**
 * The tracks to choose from, said whose they are while watching someone
 * else's film (`sharer`: their name; null when the film is my own, where
 * there is nothing to tell apart).
 */
function trackGroups(tracks: readonly TrackChoice[], sharer: string | null): TrackGroup[] {
  if (tracks.length === 0) return [];
  if (sharer === null) return [{ heading: null, tracks: [...tracks] }];
  return [
    { heading: `From ${sharer}’s file`, tracks: tracks.filter((track) => track.from === 'sharer') },
    { heading: 'Mine', tracks: tracks.filter((track) => track.from === 'mine') },
  ].filter((group) => group.tracks.length > 0);
}

/** Why the speed can't be changed here (null: it can). */
function speedReason({ locked, stream, sharer }: { locked: boolean; stream: boolean; sharer: string | null }): string | null {
  const name = sharer ?? 'the sharer';
  if (locked) return `${capital(name)} sets the speed.`;
  if (stream) return `A live stream runs at ${name}’s speed.`;
  return null;
}

/** Said to someone who sees no subtitles at all over a stream. */
function missingTracksNote({ tracks, stream, sharer }: { tracks: number; stream: boolean; sharer: string | null }): string | null {
  if (tracks > 0 || !stream) return null;
  return `Only subtitles inside ${sharer ?? 'the sharer'}’s file come along. You can load your own.`;
}

export { missingTracksNote, SPEEDS, speedReason, trackGroups };
export type { TrackChoice, TrackGroup };
