/** The player's keyboard: Space/K, J/L, arrows, M, F. */

type KeyAction = { type: 'toggle' } | { type: 'seek'; by: number } | { type: 'mute' } | { type: 'fullscreen' };

type KeyInput = { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean };

function playerKey({ key, ctrlKey, metaKey, altKey }: KeyInput): KeyAction | null {
  if (ctrlKey || metaKey || altKey) return null;
  switch (key) {
    case ' ':
    case 'k':
      return { type: 'toggle' };
    case 'ArrowLeft':
      return { type: 'seek', by: -5 };
    case 'ArrowRight':
      return { type: 'seek', by: 5 };
    case 'j':
      return { type: 'seek', by: -10 };
    case 'l':
      return { type: 'seek', by: 10 };
    case 'm':
      return { type: 'mute' };
    case 'f':
      return { type: 'fullscreen' };
    default:
      return null;
  }
}

export { playerKey };
export type { KeyAction };
