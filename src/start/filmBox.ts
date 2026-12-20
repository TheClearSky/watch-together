type Size = { width: number; height: number };
type Box = Size & { x: number; y: number };

/**
 * Where a paused film is seen in the room, in px from the window's corner, and
 * how much of its picture that is, from the top (a share of its height). The
 * player fits the whole film into its box, which stands on the folded strip;
 * the open band and the player's bar then cover its foot.
 */
function seenFilmBox(window: Size, paper: { strip: number; band: number; bar: number }, film: Size): { frame: Box; share: number } {
  const box = { width: window.width, height: window.height - paper.strip };
  const scale = Math.min(box.width / film.width, box.height / film.height);
  const width = film.width * scale;
  const height = film.height * scale;
  const x = (box.width - width) / 2;
  const y = (box.height - height) / 2;
  const seen = Math.max(0, Math.min(height, window.height - paper.band - paper.bar - y));
  return { frame: { x, y, width, height: seen }, share: seen / height };
}

export { seenFilmBox };
export type { Box, Size };
