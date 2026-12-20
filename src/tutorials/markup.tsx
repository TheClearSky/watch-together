import type { ReactNode } from 'react';
import type { Line } from '@theclearsky/easy-tutorial-builder';
import { withNames } from './names';

/**
 * The script text format's tiny markdown subset — `**bold**`, `*em*`,
 * `` `code` ``, `[[key]]`, and `{name}` for a button whose name depends on
 * the screen (see `names.ts`) — turned into React elements. Never HTML: a
 * script is data and may one day come from outside the app. Bold is for the
 * names of buttons only, exactly as they are printed; a unit test compares
 * them with the app's own labels.
 */

const TOKEN = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[\[[^\]]+\]\])/g;

function inline(text: string): ReactNode[] {
  return withNames(text).split(TOKEN).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4)
      return (
        <strong key={index} className='font-semibold text-[var(--wt-gold-text)]'>
          {part.slice(2, -2)}
        </strong>
      );
    if (part.startsWith('[[') && part.endsWith(']]'))
      return (
        <kbd
          key={index}
          className='mx-0.5 inline-block min-w-[1.6em] rounded-[2px] border border-b-2 border-[var(--wt-edge-dark)] px-1 text-center text-[length:var(--wt-t2)] leading-5'
        >
          {part.slice(2, -2)}
        </kbd>
      );
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2)
      return (
        <code key={index} className='bg-[var(--wt-night)] px-1 text-[length:var(--wt-t2)]'>
          {part.slice(1, -1)}
        </code>
      );
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) return <em key={index}>{part.slice(1, -1)}</em>;
    return part;
  });
}

/** The same words without markup — for the screen-reader live region. */
function plainText(lines: readonly Line[]): string {
  return lines
    .map((line) => withNames(line.say).replace(/\*\*|`|\[\[|\]\]/g, '').replace(/\*([^*]+)\*/g, '$1'))
    .join(' ');
}

export { inline, plainText };
