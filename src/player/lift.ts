/**
 * Subtitles stay readable while something covers the film's foot: they rise,
 * the film itself never moves or resizes.
 */

type Picture = { top: number; height: number };

/** How far the subtitles rise, in px from the player's foot. `wanted` is the
 *  shell's own number; without one they clear the bar while it shows. */
function subtitleRise(wanted: number | undefined, bar: { visible: boolean; height: number }): number {
  if (wanted !== undefined) return Math.max(0, wanted);
  return bar.visible ? bar.height : 0;
}

/** The same rise for subtitles drawn over the PICTURE: a letterbox bar under
 *  it already clears part of the way. */
function pictureRise(rise: number, boxHeight: number, picture: Picture): number {
  return Math.max(0, rise - Math.max(0, boxHeight - picture.top - picture.height));
}

/** One printed line of a browser's own subtitles, as a share of the video's height. */
const CUE_LINE = 0.06;

/** The `line` of a cue that rises by whole lines, counted up from the foot
 *  (for browsers whose subtitle box cannot be moved by CSS). */
function cueLine(rise: number, videoHeight: number, text: string): number | 'auto' {
  if (rise <= 0 || videoHeight <= 0) return 'auto';
  return -(Math.ceil(rise / (videoHeight * CUE_LINE)) + text.split('\n').length);
}

export { cueLine, pictureRise, subtitleRise };
export type { Picture };
