/** The three places a line of mine is printed, beside the requests of others. */
import type { CSSProperties, FocusEvent, PointerEvent, ReactNode } from 'react';
import { Button, cx, ExpiryRule, Icon, Kicker, Stamp } from '../ui';
import { useCarriedFocus } from './AskActions';
import type { Line } from './line';
import { pickLines, SLIPS } from './line';
import { SettledButton } from './SettledButton';
import type { LineDesk } from './useLines';

/** It waits while the mouse is on it or the keyboard in it. */
const holdProps = (line: Line, desk: LineDesk) => ({
  onPointerEnter: (event: PointerEvent) => event.pointerType === 'mouse' && desk.hold(line.id, true),
  onPointerLeave: (event: PointerEvent) => event.pointerType === 'mouse' && desk.hold(line.id, false),
  onFocus: () => desk.hold(line.id, true),
  onBlur: (event: FocusEvent) => {
    if (!event.currentTarget.contains(event.relatedTarget)) desk.hold(line.id, false);
  },
});

function LineWords({ line }: { line: Line }) {
  return (
    <>
      {(line.strong || line.text) && (
        <span className='wt-line-t' title={[line.strong, line.text].filter(Boolean).join(' ')}>
          {line.strong && <b>{line.strong}</b>} {line.text}
        </span>
      )}
      {line.progress !== undefined && (
        <span
          className='wt-line-rule'
          role='progressbar'
          aria-label={line.kicker}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.floor(line.progress * 100)}
          style={{ '--wt-done': line.progress } as CSSProperties}
        />
      )}
      {line.after && <span className='wt-line-after'>{line.after}</span>}
    </>
  );
}

/** What I can do about it. The first button stays the same one when the line changes under it. */
function LineActions({ line, place }: { line: Line; place: string }) {
  const ref = useCarriedFocus(line.topic);
  const at = `${line.id} ${place}`;
  if (line.actions.length === 0 && !line.clock && !line.onDismiss) return null;
  return (
    <span ref={ref} className='wt-ask-acts'>
      {line.actions.map((action, index) => (
        <SettledButton key={index} place={at} variant='act' cap className='wt-foot-act' data-wt={action.hook} data-answer={String(index)} aria-label={action.say} onClick={action.run}>
          {action.label}
        </SettledButton>
      ))}
      {line.clock && <ExpiryRule key={line.id} {...line.clock} />}
      {line.onDismiss && (
        <button type='button' className='wt-ib-ink wt-notice-x wt-line-x' aria-label='Dismiss' data-answer='x' onClick={line.onDismiss}>
          <Icon name='close' size={14} />
        </button>
      )}
    </span>
  );
}

/** The ones there is no room for here are in the room's sheet. */
function More({ count, onAll }: { count: number; onAll(): void }) {
  if (count === 0) return null;
  return (
    <Button variant='act' cap className='wt-foot-act' aria-haspopup='dialog' aria-label={`${count} more`} onClick={onAll}>
      +{count}
    </Button>
  );
}

const person = (line: Line): ReactNode =>
  line.person && (
    <span className='wt-name'>
      <Stamp name={line.person.name} seed={line.person.seed} size='xs' />
      <b>{line.person.name}</b>
    </span>
  );

/** Under the line of names in the open band, after the requests. */
function BandLines({ desk, room, onAll }: { desk: LineDesk; room: number; onAll(): void }) {
  const { printed, more } = pickLines(desk.lines, desk.quiet, { place: 'band', folded: false, named: true }, room);
  return printed.map((line, index) => (
    <div key={line.topic} className='wt-cred wt-line' role='group' aria-label={line.kicker} data-wt={line.hook} {...holdProps(line, desk)}>
      {/* strong words say themselves what they are about */}
      <span className='wt-cred-k'>{line.strong ? '' : line.kicker}</span>
      <span className='wt-cred-n'>
        {person(line)}
        <LineWords line={line} />
        <LineActions line={line} place={`band ${index}`} />
        {index === printed.length - 1 && <More count={more} onAll={onAll} />}
      </span>
    </div>
  ));
}

/** Over the film's foot, where there is no open band to print them in. */
function SlipLines({ desk, folded, named, yields, spot, onAll }: { desk: LineDesk; folded: boolean; named: boolean; yields: boolean; spot: string; onAll(): void }) {
  const { printed, more } = pickLines(desk.lines, desk.quiet, { place: 'slip', folded, named, yields }, SLIPS);
  return printed.map((line, index) => (
    <div key={line.topic} className='wt-paper wt-paper--slip wt-notice wt-line-slip' role='group' aria-label={line.kicker} data-wt={line.hook} {...holdProps(line, desk)}>
      {line.person && <Stamp name={line.person.name} seed={line.person.seed} />}
      <span className='wt-line-w'>
        <Kicker as='span'>{line.person && line.progress !== undefined ? `${line.kicker} to ${line.person.name}` : line.kicker}</Kicker>
        <span className='wt-line-r'>
          <LineWords line={line} />
        </span>
      </span>
      <LineActions line={line} place={spot} />
      {index === printed.length - 1 && <More count={more} onAll={onAll} />}
    </div>
  ));
}

/** At the foot of an open sheet. */
function SheetLines({ desk }: { desk: LineDesk }) {
  const { printed } = pickLines(desk.lines, desk.quiet, { place: 'sheet', folded: false, named: false }, Infinity);
  return printed.map((line) => (
    <div key={line.topic} className={cx('wt-ask-row', 'wt-line-row')} role='group' aria-label={line.kicker} data-wt={line.hook} {...holdProps(line, desk)}>
      {line.person && <Stamp name={line.person.name} seed={line.person.seed} />}
      <span className='wt-line-w'>
        <Kicker as='span'>{line.person && line.progress !== undefined ? `${line.kicker} to ${line.person.name}` : line.kicker}</Kicker>
        <span className='wt-line-r'>
          <LineWords line={line} />
        </span>
      </span>
      <LineActions line={line} place='sheet' />
    </div>
  ));
}

export { BandLines, SheetLines, SlipLines };
