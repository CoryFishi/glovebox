/** Tags that begin a line of their own. */
const BLOCKS = /^(address|article|aside|blockquote|body|center|dd|div|dl|dt|fieldset|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|section|table|ul)$/;
/** Nobody reads these. */
const SILENT = /^(button|head|iframe|input|math|noscript|object|script|select|style|svg|template|textarea|title)$/;
const HIDDEN = /display\s*:\s*none|visibility\s*:\s*hidden|max-height\s*:\s*0(px)?\s*(;|$)|font-size\s*:\s*0(px)?\s*(;|$)/i;
/** How wide a table may be before its columns only stay apart instead of below each other. */
const WIDEST = 100;

/** What somebody would read on a web page or in an e-mail. Nothing in it runs or loads. */
export function textOfHtml(html: string): string {
  // The policy of this page counts for its styles too, and some browsers report each of them. Under another name they are no styles.
  const plain = html.replace(/<style\b[^]*?<\/style\s*>/gi, '').replace(/(\s)style(?=\s*=)/gi, '$1data-style');
  const { title, body } = new DOMParser().parseFromString(plain, 'text/html');
  return [title, ...linesOf(body)].join('\n');
}

function linesOf(parent: Node): string[] {
  const lines = [''];
  const say = (text: string) => {
    const before = lines.pop() ?? '';
    lines.push(before + (before === '' || before.endsWith(' ') ? text.trimStart() : text));
  };
  for (const node of parent.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) say((node.nodeValue ?? '').replace(/\s+/g, ' '));
    if (!isElement(node) || SILENT.test(node.localName) || isHidden(node)) continue;
    const { localName: tag } = node;
    if (tag === 'br') lines.push('');
    // The name of a shop is often only in its logo.
    else if (tag === 'img') say(` ${node.getAttribute('alt') ?? ''} `);
    else if (tag === 'pre') lines.push(...(node.textContent ?? '').split('\n'), '');
    else if (tag === 'table') lines.push(...rowsOf(node as HTMLTableElement), '');
    else if (BLOCKS.test(tag)) lines.push(...linesOf(node), '');
    else {
      const [first = '', ...rest] = linesOf(node);
      say(first);
      lines.push(...rest);
    }
  }
  return lines.map((line) => line.trimEnd());
}

/** Cells next to each other stay next to each other, whether they are a list of prices or hold half of the page each. */
function rowsOf(table: HTMLTableElement): string[] {
  const rows = [...table.rows].map((row) =>
    [...row.cells].filter((cell) => !isHidden(cell)).map((cell) => linesOf(cell).filter((line, at, all) => line || (at > 0 && all[at + 1]))),
  );
  const longest = (cell: string[] | undefined) => Math.max(0, ...(cell ?? []).map(({ length }) => length));
  const several = rows.filter((cells) => cells.filter(({ length }) => length).length > 1);
  const widths = Array.from({ length: Math.max(0, ...rows.map(({ length }) => length)) }, (_, column) => Math.max(...several.map((cells) => longest(cells[column])), 0));
  const fits = widths.reduce((sum, width) => sum + width + 3, 0) <= WIDEST;
  return rows.flatMap((cells) => {
    if (cells.filter(({ length }) => length).length < 2) return cells.flat();
    return Array.from({ length: Math.max(...cells.map(({ length }) => length)) }, (_, line) =>
      cells.map((cell, column) => (cell[line] ?? '').padEnd(fits ? (widths[column] ?? 0) : longest(cell))).join('   ').trimEnd(),
    );
  });
}

const isHidden = (element: Element) => element.hasAttribute('hidden') || HIDDEN.test(element.getAttribute('data-style') ?? '');

/** `instanceof` would ask for the window the page belongs to, and it has none. */
const isElement = (node: Node): node is Element => node.nodeType === Node.ELEMENT_NODE;
