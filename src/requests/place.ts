/** Where requests and notices stand, from what is open on the stage. */

type Place = 'sheet' | 'band' | 'slip';

type PlaceInput = {
  sheet: boolean;
  band: boolean;
  folded: boolean;
  /** Touch: the band's small buttons are no target for a finger. */
  finger: boolean;
  /** The width of the line of names' box; 0 where the band has none. */
  credsWidth: number;
};

/** The narrowest box a request line fits in with a name of some length read whole. */
const LINE_PX = 600;

function requestPlace({ sheet, band, folded, finger, credsWidth }: PlaceInput): Place {
  if (sheet) return 'sheet';
  return band && !folded && !finger && credsWidth >= LINE_PX ? 'band' : 'slip';
}

/**
 * Where the slips stand: above the strip, above the open band and the player's
 * bar, at the foot of a page with neither, or out of the way of a popover.
 */
type Spot = 'strip' | 'up' | 'page' | 'beside' | 'top' | 'sheet';

type SpotInput = { sheet: boolean; band: boolean; folded: boolean; wide: boolean; popover: boolean };

function zoneSpot({ sheet, band, folded, wide, popover }: SpotInput): Spot {
  if (sheet) return 'sheet';
  if (!band) return 'page';
  if (popover && !wide) return 'top';
  if (folded) return 'strip';
  return popover ? 'beside' : 'up';
}

export { requestPlace, zoneSpot };
export type { Place, Spot };
