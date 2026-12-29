import type { Piece } from '../../src/core/records.ts';

/**
 * Runs in the page. Reads the finished layout: which words stand together, and where. Words of different blocks or
 * table cells stay apart, even if they are close.
 */
export function piecesOn(): { pieces: Piece[]; heights: number[]; cut: string[] } {
  interface Word { text: string; left: number; top: number; right: number; bottom: number; size: number; block: Element; tight: boolean }
  const pieces: Piece[] = [];
  const heights: number[] = [];
  const cut: string[] = [];
  const blockOf = (element: Element): Element => {
    let block = element;
    while (block.parentElement && /^(inline|contents)/.test(getComputedStyle(block).display) && getComputedStyle(block).position !== 'absolute') block = block.parentElement;
    return block;
  };

  for (const [page, sheet] of [...document.querySelectorAll('.page')].entries()) {
    const paper = sheet.getBoundingClientRect();
    heights.push(paper.height);
    const words: Word[] = [];
    const walker = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
    let glued = false;
    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      const parent = node.parentElement;
      if (!parent) continue;
      const style = getComputedStyle(parent);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      const upper = style.textTransform === 'uppercase';
      const block = blockOf(parent);
      for (const match of node.data.matchAll(/\S+/g)) {
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        const boxes = [...range.getClientRects()].filter((box) => box.width > 0 && box.height > 0);
        if (boxes.length === 0) continue;
        const box = range.getBoundingClientRect();
        words.push({
          text: upper ? match[0].toUpperCase() : match[0], left: box.left, top: box.top, right: box.right, bottom: box.bottom,
          size: Number.parseFloat(style.fontSize), block, tight: match.index === 0 && glued,
        });
      }
      glued = /\S$/.test(node.data);
    }

    let open: Word | null = null;
    const close = () => {
      if (!open) return;
      const { text, left, top, right, bottom } = open;
      if (right > paper.right + 1 || bottom > paper.bottom + 1 || left < paper.left - 1 || top < paper.top - 1) cut.push(text);
      const share = (value: number) => Math.round(value * 1e5) / 1e5;
      pieces.push({
        text, page, x: share((left - paper.left) / paper.width), y: share((top - paper.top) / paper.height),
        width: share((right - left) / paper.width), height: share((bottom - top) / paper.height),
      });
    };
    for (const word of words) {
      const gap = open ? word.left - open.right : 0;
      const sameLine = open && word.block === open.block && Math.abs((word.top + word.bottom) / 2 - (open.top + open.bottom) / 2) < 0.6 * Math.min(word.size, open.size);
      if (open && sameLine && gap > -1 && gap < 0.95 * Math.max(word.size, open.size)) {
        open.text += (word.tight && gap < 0.12 * word.size ? '' : ' ') + word.text;
        open.right = Math.max(open.right, word.right);
        open.top = Math.min(open.top, word.top);
        open.bottom = Math.max(open.bottom, word.bottom);
        open.size = Math.max(open.size, word.size);
      } else {
        close();
        open = { ...word };
      }
    }
    close();
  }
  return { pieces, heights, cut };
}
