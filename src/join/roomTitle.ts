/** A room's printed name: the words of its code, "plucky-cedar-5059" → "Plucky Cedar". */
function roomTitle(code: string): string {
  const words = code.split('-').filter((part) => part !== '' && !/^\d+$/.test(part));
  if (words.length === 0) return code;
  return words.map((word) => word[0].toUpperCase() + word.slice(1)).join(' ');
}

export { roomTitle };
