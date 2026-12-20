/**
 * How a film's file name is printed on a card: the title without its
 * extension, and the container in capitals ("Lantern Walk.mkv" → "Lantern
 * Walk", "MKV"). Nothing else is guessed from the name.
 */
function filmLabel(fileName: string): { title: string; format: string | null } {
  const match = /^(.+)\.([a-z][a-z0-9]{1,3})$/i.exec(fileName.trim());
  if (!match) return { title: fileName.trim(), format: null };
  return { title: match[1], format: match[2].toUpperCase() };
}

export { filmLabel };
