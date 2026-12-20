/**
 * Stamp: the one avatar grammar, a postage stamp. A perforated paper stamp, an ink plate inside, the
 * person's initial in Shippori. The saved avatar seed picks one of six engraved plates printed around a
 * clear cartouche (`stampModel.ts`), so NEW FACE visibly changes the stamp and the protocol's `avatar` keeps its job.
 *
 *   owner   a paper hairline printed inside the plate
 *   hollow  someone at the door: an unprinted plate, ink initial, no engraving
 *   sizes   xs 20x25 (the line of names) · sm 25x30 (default) · md 40x45 (cards, cast rows) · lg 50x60 (invitation)
 *
 * Decoration by default (aria-hidden: the name is printed beside it); pass `label` when it stands alone.
 */
import { cx } from './cx';
import { initialOf, plateFor, plateForSeed, seedFromId, type Plate } from './stampModel';

export type StampSize = 'xs' | 'sm' | 'md' | 'lg';

export interface StampProps {
  /** The person's name; the initial comes from it unless `initial` is given. */
  name?: string;
  initial?: string | null;
  /** The saved avatar seed (0-65535). */
  seed?: number;
  /** Without a seed the plate comes from the member id (else the name). */
  memberId?: string;
  /** Force a plate (the gallery). */
  plate?: Plate;
  size?: StampSize;
  owner?: boolean;
  hollow?: boolean;
  /** A spoken name when the stamp stands alone (it becomes an image). */
  label?: string;
  className?: string;
}

export function Stamp({ name, initial, seed, memberId, plate, size = 'sm', owner = false, hollow = false, label, className }: StampProps) {
  const letter = initial === undefined ? initialOf(name) : initial;
  const engraved: Plate | undefined = hollow
    ? undefined
    : (plate ?? (seed !== undefined ? plateForSeed(seed) : memberId !== undefined ? plateFor(undefined, memberId) : plateForSeed(seedFromId(name ?? ''))));
  // An initial written with joined letters (ज्यो) is as wide as two: one size smaller, or it runs into the frame.
  const wide = [...(letter ?? '')].length > 2;
  return (
    <span
      className={cx('wt-pstw', size !== 'sm' && `wt-pstw--${size}`, className)}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <span className={cx('wt-pst', owner && 'wt-pst--owner', hollow && 'wt-pst--hollow')}>
        <span className={cx('wt-pst-i', wide && 'wt-pst-i--wide')} data-plate={engraved}>
          {letter ?? <i className="wt-pst-d" />}
        </span>
      </span>
    </span>
  );
}
