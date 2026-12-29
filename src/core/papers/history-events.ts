import { isNearlyDay } from './history-blocks.ts';
import { dayCellOf, isWhole, type Layout, type Part } from './history-columns.ts';
import { bitsOf, columnAt, isAcross, isWords, type Bit } from './history-heads.ts';
import type { lettersOf } from './history-letters.ts';
import { isPicture, itemsIn, type Item } from './history-told.ts';
import { isAddress } from './history-words.ts';
import { dayOf, type Day } from './table-days.ts';
import { isOffice } from './table-entries.ts';
import { CLEAR, clearness, legibility, type Cell, type Line } from './visit-lines.ts';

/** What a report has in its columns about each day. */

export interface Event {
  line: Line;
  /** Missing if nobody could read it. */
  day: Day | undefined;
  /** Whether anything stands where the day should be. */
  isDated: boolean;
  /** How well it was read, from 0 to 1. */
  sure: number;
  stand: Bit | undefined;
  source: Bit[];
  told: Bit[];
  items: Item[];
  /** Where each column begins in its first line. */
  lefts: (number | undefined)[];
}

export function eventsIn(parts: readonly Part[], { said, named }: ReturnType<typeof lettersOf>): Event[] {
  const events: Event[] = [];
  const dayBelow = centeredIn(parts);
  const isRead = new Set(dayBelow.values());
  let open: Event | undefined;
  // Below the last event stands what the words of the report mean.
  let isOver = false;
  for (const part of parts) {
    if (part.isHeaded) [open, isOver] = [undefined, false];
    const { lines } = part;
    const pieces = lines.flatMap((line) => line.pieces);
    const edges = { left: pieces.reduce((edge, { x }) => Math.min(edge, x), 1), right: pieces.reduce((edge, { x, width }) => Math.max(edge, x + width), 0) };
    lines.forEach((line, index) => {
      if (open && open.told.length > 0 && isWrapped(line, lines[index - 1], edges)) {
        open.told.push({ text: line.cells[0]!.text, sure: 1 });
        return;
      }
      const { source, told, lefts, ...own } = cellsOf(line, part, open);
      const dated = dayBelow.get(line) ?? line;
      const { day, stand } = dated !== line ? cellsOf(dated, part, undefined) : isRead.has(line) ? { day: NOTHING, stand: NOTHING } : own;
      const digits = digitsOf(dated, day.text);
      const [on, mendedOn] = [dayOf(digits), dayOf(digits.replace(/^(\d\d)\W?(\d\d)\W?((?:19|20)\d\d)$/, '$1/$2/$3'))];
      const isDay = isWhole(on) || isWhole(mendedOn);
      const isUnread = isNearlyDay(day.text) || NO_DAY.test(day.text);
      // A single letter or number is only a mark that was misread.
      if (!isDay && (isAcross(line, part.borders) || (part.day === 0 && /[a-z]{4}/i.test(day.text) && !isUnread))) {
        [open, isOver] = [undefined, true];
        return;
      }
      const isNew = isDay || isUnread || (told.text !== '' && (isOver ? ONLY_SERVICED.test(told.text) : !open || (open.told.length > 0 && isUndated(stand, source, told, open, lines[index + 1], part))));
      if (isNew) {
        isOver = false;
        const isExact = isWhole(on);
        open = { line: dated, day: isExact ? on : isWhole(mendedOn) ? mendedOn : undefined, isDated: day.text !== '' && !NO_DAY.test(day.text), sure: isExact ? day.sure : Math.min(day.sure, CLEAR - 0.1), stand: /\d/.test(stand.text) ? stand : undefined, source: [], told: [], items: [], lefts };
        events.push(open);
      }
      if (source.text) open?.source.push(source);
      if (told.text) open?.told.push(told);
    });
  }
  return events.map((event) => ({ ...event, source: mended(event.source, named), items: itemsIn(mended(event.told, said)) }));
}

export const mended = (bits: readonly Bit[], by: (text: string) => string) => bits.map((bit) => ({ ...bit, text: by(bit.text) }));

/** Some web pages have the day of an event in the middle of its lines. For each of these events, this has its first line, and the line with the day. */
function centeredIn(parts: readonly Part[]): Map<Line, Line> {
  const blocks = parts.flatMap((part) => {
    const all: Line[][] = [];
    part.lines.forEach((line, index) => {
      const before = part.lines[index - 1];
      if (before && line.middle - before.middle < 1.9 * line.height) all.at(-1)!.push(line);
      else all.push([line]);
    });
    return all.flatMap((block) => {
      const dated = block.filter((line) => dayCellOf(line, part));
      return dated.length === 1 && block.length > 1 ? [{ first: block[0]!, last: block.at(-1)!, day: dated[0]! }] : [];
    });
  });
  const below = blocks.filter(({ first, day }) => first !== day);
  const middle = below.filter(({ first, last, day }) => Math.abs(day.middle - (first.middle + last.middle) / 2) < 0.4 * day.height);
  return new Map(middle.length > 1 && middle.length * 2 > blocks.length ? below.map(({ first, day }) => [first, day]) : []);
}

const NOTHING: Bit = { text: '', sure: 1 };
const NO_DAY = /^\W*(?:(?:date )?not (?:reported|available|known)|unknown|n\/a)\W*$/i;
const ONLY_SERVICED = /^\W*(?:[a-z]\W+)?vehicle serviced\W*$/i;

/** On a web page, a text that is too long for its column goes on at the left edge of the page. */
function isWrapped({ cells: [cell, ...others], pieces: [piece] }: Line, before: Line | undefined, edges: { left: number; right: number }): boolean {
  const [word] = /^[A-Za-z]\S*/.exec(cell!.text) ?? [];
  if (!word || !piece || !before || others.some(({ text }) => !isPicture(text)) || /[:\d]/.test(cell!.text)) return false;
  const end = Math.max(...before.pieces.map(({ x, width }) => x + width)) + (word.length + 1) * (piece.width / piece.text.length);
  return cell!.left < edges.left + 0.01 && end > edges.right;
}

/** Whether something begins whose day is missing. Whoever publishes a report can black it out, and a photo can lose it. Then it isn't about the day above. */
function isUndated(stand: Bit, source: Bit, told: Bit, open: Event, next: Line | undefined, part: Part): boolean {
  if (/^\d{1,3}(?:[,.]\d{3})+$|^\d{1,6}$/.test(stand.text) || ONLY_SERVICED.test(told.text)) return true;
  if (/^\W*(?:damage|accident) report\W*$/i.test(source.text) && /\breported\b|\btotal loss\b/i.test(told.text)) return true;
  const isComplete = open.source.some(({ text }) => isAddress(text) || isOffice(text));
  // 'Nevada' above 'Motor Vehicle Dept.'
  return isComplete && !isAddress(source.text) && (isOffice(source.text) || (/^[A-Z][a-z]/.test(source.text) && !!next && isOffice(bitsOf(next, part.borders)[part.source]!.text)));
}

const digitsOf = ({ text, digits }: Line, words: string): string => {
  const at = text.indexOf(words);
  return at < 0 ? words : digits.slice(at, at + words.length);
};

type Cells = Record<'day' | 'stand' | 'source' | 'told', Bit> & Pick<Event, 'lefts'>;

/** What a line says in each column. */
function cellsOf(line: Line, { columns, borders, ...at }: Part, open: Event | undefined): Cells {
  // Two or three letters that could hardly be read are what is left of a logo.
  const pieces = line.pieces.filter(({ text, sure = 1 }) => !(sure < 0.6 && /^[a-z]{1,3}$/i.test(text)) && !isPicture(text));
  const cells = line.cells.filter(({ text, left, right }) => !isPicture(text) && pieces.some(({ x, width }) => x + width / 2 >= left && x + width / 2 <= right));
  const lefts = columns.map(() => undefined as number | undefined);
  const bits = columns.map((): Bit => ({ text: '', sure: 1 }));
  const places = placesOf(cells, { columns, ...at }) ?? (open ? cells.map((cell) => placeBelow(cell, open.lefts)) : []);
  if (places.length > 0 && places.every((place) => place >= 0)) {
    cells.forEach((cell, index) => {
      const place = { line, from: cell.from, to: cell.to };
      bits[places[index]!] = { text: cell.text.trim(), sure: isWords(cell.text) ? legibility(place) : clearness(place) };
      lefts[places[index]!] = cell.left;
    });
    // Below their headings, the borders know better.
    if (cells.every(({ left }, index) => columnAt(borders, left + 0.01) === places[index])) lefts.fill(undefined);
  } else {
    const last = borders.at(-1)!;
    // A box with advice begins a bit to the left of the comments.
    const isBoxed = ({ x, width }: Line['pieces'][number]) => x < last && x + width / 2 > last && x > columns[at.source]!.left + 0.02;
    bitsOf({ ...line, pieces: pieces.map((piece) => (isBoxed(piece) ? { ...piece, x: last } : piece)) }, borders).forEach((bit, column) => (bits[column] = bit));
  }
  const [day, stand, source] = apart(bits[at.day]!, bits[at.stand]!, bits[at.source]!);
  // A picture on the page can shift the border: '61,204' is still a text of its own beside 'Nevada'.
  const miles = stand.text ? undefined : cells.find(({ text }) => /^\d{1,3}(?:,\d{3})+$/.test(text) && source.text.startsWith(`${text} `))?.text;
  if (miles) return { day, stand: { ...source, text: miles }, source: { ...source, text: source.text.slice(miles.length + 1) }, told: bits.at(-1)!, lefts };
  return { day, stand, source, told: bits.at(-1)!, lefts };
}

/** The day, the mileage and the shop can be so close to each other that they look like one. */
function apart(day: Bit, stand: Bit, source: Bit): readonly [Bit, Bit, Bit] {
  const [, own = '', name = ''] = /^(.*?\d[\d,.]*) +([A-Z].*)$/i.exec(stand.text) ?? [];
  if (/[a-z]{2}/i.test(name) && !/^(?:miles|mi|km)\b/i.test(name)) return apart(day, { ...stand, text: own }, { text: `${name} ${source.text}`.trim(), sure: Math.min(stand.sure, source.sure) });
  const [, on, miles] = /^\W*(\d{1,2}\D\d{1,2}\D\d{4}) +(\d[\d,.]*)$/.exec(`${day.text} ${stand.text}`.trim()) ?? [];
  const sure = Math.min(day.sure, stand.sure);
  return on && miles && !(day.text && stand.text) ? [{ text: on, sure }, { text: miles, sure }, source] : [day, stand, source];
}

/** Under which column of its event something stands. */
const placeBelow = ({ left, right }: Cell, lefts: Event['lefts']): number =>
  lefts.findIndex((other, at) => other !== undefined && Math.abs(other - left) < 0.012 && !lefts.some((next = 1, index) => index > at && next < right - 0.01));

/** On a page from the web, the texts can stand beside their headings, but there is still one for each of them. Only the mileage is often missing. */
function placesOf(cells: readonly Cell[], { columns, day, stand }: Layout): number[] | null {
  if (!isWhole(dayOf(cells[day]?.text ?? ''))) return null;
  if (cells.length === columns.length) return cells.map((_, index) => index);
  const isWithout = cells.length === columns.length - 1 && cells.every(({ text }, index) => index === day || /[a-z]/i.test(text)) && !cells.slice(0, -1).some(({ text }, index) => index !== day && /\d{3}/.test(text));
  return isWithout ? cells.map((_, index) => (index < stand ? index : index + 1)) : null;
}
