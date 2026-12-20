/** Seconds as the player prints them: `0:07`, `41:12`, `1:52:30`. */
function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return '--:--';
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

/** The running time, printed as wide as the film's length (`0:41:12` of
 *  `1:52:30`), so the numbers keep their shape when the first hour passes. */
function formatClock(seconds: number, duration: number): string {
  const text = formatTime(seconds);
  if (!Number.isFinite(seconds) || !Number.isFinite(duration) || duration < 3600 || seconds >= 3600) return text;
  return `0:${text.padStart(5, '0')}`;
}

export { formatClock, formatTime };
