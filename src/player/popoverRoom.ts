/** How tall a popover above the bar may grow before it scrolls: what is left
 *  over the bar, less the gap under it and the margin above it. */
function popoverRoom(hostHeight: number, spaceBelow: number, gap = 16, margin = 16): number {
  return Math.max(120, Math.round(hostHeight - spaceBelow - gap - margin));
}

export { popoverRoom };
