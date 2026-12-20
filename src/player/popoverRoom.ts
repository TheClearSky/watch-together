/** How tall a popover off the bar may grow before it scrolls: what is left over the bar, or under it where
 *  that is more, less the gap to the bar and the margin at the edge. `spaceBelow` counts from the bar's top. */
function popoverRoom(hostHeight: number, spaceBelow: number, barHeight = spaceBelow, gap = 16, margin = 16): number {
  const most = Math.max(hostHeight - spaceBelow, spaceBelow - barHeight);
  return Math.max(120, Math.round(most - gap - margin));
}

export { popoverRoom };
