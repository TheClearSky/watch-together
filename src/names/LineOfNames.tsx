import { useLayoutEffect, useRef, useState } from 'react';
import { Button, Diamond, RemoteMark, Stamp } from '../ui';
import type { Person } from '../stage/bandModel';
import { SettledButton } from '../requests/SettledButton';
import { fitNames } from './fitNames';
import './names.css';

type LineOfNamesProps = {
  context: 'line' | 'strip';
  people: readonly Person[];
  /** Who has the remote of the film on screen; null when no film is shown. */
  holder: string | null;
  /** The film is mine and someone else has its remote. */
  onTakeBack?: () => void;
  /** Everyone, for when they do not all fit here. */
  onAll(): void;
};

/** What "+12" takes. */
const MORE_PX = 34;

/** The space before "has the remote". */
const CREDIT_GAP_PX = 13;

/** How much of the row this line may take: what its neighbours leave. (The sentence after it only takes what is left over.) */
function roomFor(line: HTMLElement, gap: number): number {
  const row = line.parentElement!;
  const style = getComputedStyle(row);
  let room = row.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  for (const other of row.children) if (other !== line) room -= (other.classList.contains('wt-cred-tail') ? 0 : (other as HTMLElement).offsetWidth) + gap;
  return room;
}

/**
 * Who is here, each with their stamp; the remote is billed beside its holder.
 * When they do not all fit, the last ones go behind a "+N". They stay in the
 * page unseen, so that their width is known when there is room again.
 */
function LineOfNames({ context, people, holder, onTakeBack, onAll }: LineOfNamesProps) {
  const line = useRef<HTMLSpanElement>(null);
  const [printed, setPrinted] = useState('');
  const [tight, setTight] = useState(false);
  const keep = people.findIndex((person) => person.id === holder);
  const key = people.map((person) => person.id).join(' ');

  useLayoutEffect(() => {
    const element = line.current;
    const row = element?.parentElement;
    if (!element || !row) return;
    const names = [...element.querySelectorAll<HTMLElement>('.wt-name')];
    const measure = () => {
      const gap = parseFloat(getComputedStyle(element).columnGap) || 0;
      const available = Math.floor(roomFor(element, parseFloat(getComputedStyle(row).columnGap) || 0));
      const widths = names.map((name) => name.offsetWidth);
      // Too little room for the holder's line even alone: the engraved name
      // and its rule stay, the words beside it go.
      const credit = keep < 0 ? null : names[keep].querySelector<HTMLElement>('.wt-rm-credit');
      const words = credit ? credit.offsetWidth + CREDIT_GAP_PX : 0;
      if ('tight' in element.dataset) widths[keep] += words;
      const short = words > 0 && widths[keep] + (names.length > 1 ? gap + MORE_PX : 0) > available;
      if (short) widths[keep] -= words;
      setTight(short);
      setPrinted(fitNames({ widths, gap, available, moreWidth: MORE_PX, keep }).map((is) => (is ? '1' : '0')).join(''));
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const watched of [row, ...names, ...[...row.children].filter((other) => other !== element)]) observer.observe(watched);
    return () => observer.disconnect();
  }, [key, keep]);

  const lead = Math.max(0, printed.indexOf('1'));
  const out = people.filter((_, index) => printed[index] === '0');
  return (
    <span ref={line} className={`wt-names wt-names--${context}`} data-tight={tight || undefined}>
      {people.map((person, index) => {
        const holds = person.id === holder;
        return (
          <span key={person.id} className='wt-name' data-out={printed[index] === '0' || undefined} data-lead={index === lead || undefined}>
            {index > 0 && <Diamond tight />}
            <Stamp name={person.name} seed={person.seed} owner={person.owner} size={context === 'line' ? 'xs' : 'sm'} />
            <RemoteMark context={context} holder={holds} note={person.me && <span className='wt-name-you'>You</span>}>
              <b>{person.name}</b>
            </RemoteMark>
            {holds && onTakeBack && (
              <SettledButton place={person.id} variant='act' cap data-wt='band-take-back' className='wt-foot-act' aria-label={`Take the remote back from ${person.name}`} onClick={onTakeBack}>
                Take back
              </SettledButton>
            )}
          </span>
        );
      })}
      {out.length > 0 && (
        <Button
          variant='act'
          cap
          data-wt='more-names'
          className='wt-foot-act'
          aria-haspopup='dialog'
          aria-label={`${out.length} more here: ${out.map((person) => person.name).join(', ')}`}
          title={out.map((person) => person.name).join(', ')}
          onClick={onAll}
        >
          +{out.length}
        </Button>
      )}
    </span>
  );
}

export { LineOfNames };
