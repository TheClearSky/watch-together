/**
 * Which names fit on one line. The rest go behind a "+N". Whoever has the
 * remote is always printed, wherever they stand in the line.
 */
type FitInput = {
  /** Each name's width, its leading mark included. */
  widths: readonly number[];
  gap: number;
  available: number;
  /** What the "+N" itself takes. */
  moreWidth: number;
  /** The index that must stay; -1 for nobody. */
  keep: number;
};

/** One entry per name: is it printed? At least one always is. */
function fitNames({ widths, gap, available, moreWidth, keep }: FitInput): boolean[] {
  const total = widths.reduce((sum, width) => sum + width, 0) + gap * Math.max(0, widths.length - 1);
  if (total <= available) return widths.map(() => true);
  const kept = keep >= 0 && keep < widths.length ? keep : 0;
  let left = available - moreWidth - gap - widths[kept];
  let cut = false;
  return widths.map((width, index) => {
    if (index === kept) return true;
    if (!cut && width + gap <= left) {
      left -= width + gap;
      return true;
    }
    // In order: nobody further down the line is printed before someone left out.
    cut = true;
    return false;
  });
}

export { fitNames };
