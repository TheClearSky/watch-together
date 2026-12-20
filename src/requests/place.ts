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
 * bar, at the foot of a page with neither, out of the way of a popover, or over
 * the film's foot where the chat lies under the film. On a phone's own pages
 * ('leaf') they stand above the band.
 */
type Spot = 'strip' | 'up' | 'page' | 'beside' | 'top' | 'film' | 'sheet' | 'leaf';

type SpotInput = { sheet: boolean; band: boolean; folded: boolean; wide: boolean; popover: boolean; under?: boolean };

function zoneSpot({ sheet, band, folded, wide, popover, under }: SpotInput): Spot {
  if (sheet) return 'sheet';
  if (!band) return 'page';
  if (popover && !wide) return 'top';
  if (under) return 'film';
  if (folded) return 'strip';
  return popover ? 'beside' : 'up';
}

export { requestPlace, zoneSpot };
export type { Place, Spot };
