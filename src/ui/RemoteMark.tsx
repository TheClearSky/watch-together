/**
 * RemoteMark: who has the remote. The holder is billed, engraved.
 *
 * No box. The mark WRAPS the holder's name: the name is engraved (Shippori caps in a line, the card's own type on
 * a card) over a thick-thin rule broken by a diamond, with HAS THE REMOTE in tracked Barlow beside it, like a
 * playbill credit. A non-holder renders the plain name, untouched. This is the ONE component that draws the mark
 * nothing else may style it.
 *
 *   line       the line of names in the band, the remote screen's lines
 *   strip      the folded 40 px strip
 *   card       a person card in the room's card (People): the credit sets in two lines beside the name
 *   cast       a phone cast row
 *   dark-line  on night (the phone remote line, the bar): paper name, gold rule, muted credit
 *   chat       a chat system line: the sentence already says "the remote", so only the name is engraved
 *
 * Screen readers hear the name then "has the remote" (the credit is real text, set in capitals by CSS).
 *
 * The hand-over: when `holder` turns true on a mounted mark, the rule draws under the name (0.5 s), the diamond
 * sets, then the credit (0.36 s). Only on that change, never on mount (a reload shows the rest state), never
 * under reduced motion (the CSS gates it).
 */
import { useState, type ReactNode } from 'react';
import { cx } from './cx';

export type RemoteMarkContext = 'line' | 'strip' | 'card' | 'cast' | 'dark-line' | 'chat';

export interface RemoteMarkProps {
  context: RemoteMarkContext;
  /** Does this person have the remote? (holder = controller ?? sharer) */
  holder: boolean;
  /** The name, as the context prints it. */
  children: ReactNode;
  /** Printed right after the name, before the credit: "You". */
  note?: ReactNode;
  className?: string;
}

export const REMOTE_LABEL = 'has the remote';

export function RemoteMark({ context, holder, children, note, className }: RemoteMarkProps) {
  // React's "adjust state when a prop changes" pattern: the hand-over class is set in the same render that first
  // draws the mark, so there is no frame of the finished mark before the rule starts drawing.
  const [was, setWas] = useState(holder);
  const [handover, setHandover] = useState(false);
  if (was !== holder) {
    setWas(holder);
    setHandover(holder);
  }

  if (!holder)
    return (
      <>
        {children}
        {note}
      </>
    );
  return (
    <span className={cx('wt-rm', `wt-rm--${context}`, handover && 'wt-rm--handover', className)} data-remote-holder="">
      <span className="wt-rm-name">{children}</span>
      {note}
      {context === 'chat' ? null : (
        <span className="wt-rm-credit">
          {context === 'card' ? (
            <>
              <span className="wt-rm-k">has the</span> <span className="wt-rm-k">remote</span>
            </>
          ) : (
            <span className="wt-rm-k">{REMOTE_LABEL}</span>
          )}
        </span>
      )}
    </span>
  );
}
