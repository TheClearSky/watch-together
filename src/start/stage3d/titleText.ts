/**
 * Reads a heading's lines the way the browser laid them out, and prints them
 * into a canvas in exactly the same place, size and squeeze.
 */

type TextLine = { text: string; x: number; baseline: number };
type TitleText = { font: string; squeeze: number; letterSpacing: string; lines: TextLine[] };

/** The lines of `title`, in px from the top left corner of `origin`. */
function readTitle(title: HTMLElement, origin: DOMRect): TitleText {
  const style = getComputedStyle(title);
  const squeeze = style.transform && style.transform !== 'none' ? new DOMMatrix(style.transform).a : 1;
  const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const measure = document.createElement('canvas').getContext('2d')!;
  measure.font = font;
  const ascent = measure.measureText('Hg').fontBoundingBoxAscent;
  const titleTop = title.getBoundingClientRect().top;
  // Browsers put each line's baseline on a whole pixel of the heading's own box.
  const lines: (TextLine & { top: number; node: Node; start: number; end: number })[] = [];
  const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    for (const word of (node.nodeValue ?? '').matchAll(/\S+/g)) {
      const range = document.createRange();
      const end = word.index + word[0].length;
      range.setStart(node, word.index);
      range.setEnd(node, end);
      const box = range.getClientRects()[0];
      if (!box) continue;
      const top = box.top - titleTop;
      const last = lines.at(-1);
      if (last && last.node === node && Math.abs(last.top - top) < 2) last.end = end;
      else lines.push({ text: '', x: box.left - origin.left, baseline: titleTop - origin.top + Math.round(top + ascent), top, node, start: word.index, end });
    }
  }
  return {
    font,
    squeeze,
    letterSpacing: style.letterSpacing === 'normal' ? '0px' : style.letterSpacing,
    lines: lines.map(({ node, start, end, x, baseline }) => ({ text: (node.nodeValue ?? '').slice(start, end), x, baseline })),
  };
}

function printTitle(context: CanvasRenderingContext2D, title: TitleText): void {
  context.font = title.font;
  context.textBaseline = 'alphabetic';
  context.textRendering = 'geometricPrecision'; // no snapping of its own
  context.letterSpacing = title.letterSpacing;
  for (const line of title.lines) {
    context.save();
    context.translate(line.x, line.baseline);
    context.scale(title.squeeze, 1);
    context.fillText(line.text, 0, 0);
    context.restore();
  }
}

/** How far the printed lines reach, left and right. */
function titleSpan(title: TitleText): [number, number] {
  const measure = document.createElement('canvas').getContext('2d')!;
  measure.font = title.font;
  measure.letterSpacing = title.letterSpacing;
  return [Math.min(...title.lines.map((line) => line.x)), Math.max(...title.lines.map((line) => line.x + measure.measureText(line.text).width * title.squeeze))];
}

export { printTitle, readTitle, titleSpan };
export type { TitleText };
