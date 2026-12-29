import { isWhole, WITH_DAY } from './history-columns.ts';
import { mended, type Event } from './history-events.ts';
import { isWords, type Bit } from './history-heads.ts';
import type { lettersOf } from './history-letters.ts';
import { isPicture, itemsIn, PICTURE } from './history-told.ts';
import { BELOW_NAME, isAddress, standIn } from './history-words.ts';
import { dayOf } from './table-days.ts';
import { clearness, legibility, type Line } from './visit-lines.ts';

/** On a phone, there is no place for columns: below 'Event Date - 05/07/2015' stand 'Odometer - 7', 'Data Source - Service Facility' and 'Details - Oil changed'. */
export function stackedIn(lines: readonly Line[], letters: ReturnType<typeof lettersOf>): Event[] {
  const sections: Line[][] = [[]];
  for (const line of lines) {
    if (line.cells.some(({ text }) => IS_HEADING.test(text))) sections.push([]);
    sections.at(-1)!.push(line);
  }
  return sections.filter((section) => !section.some((line) => IN_SHORT.test(line.text) || isRow(line))).flatMap((section) => eventsBelow(section, letters));
}

/** What stands above the events of each owner, or between the parts of a summary. */
const IS_HEADING = /^\W*(?:(?:19|20)\d\d|(?:owner|event) \d+\b.*|(?:purchased|owned from|usage|type|where)\b *:.*|(?:[a-z/&-]+ ){1,4}(?:history|highlights|(?:history|value) report)|key services performed\b.*|service (?:&|and) comments?.*)\W*$/i;
/** Below it, each day stands behind what was done. */
const IN_SHORT = /\bservice highlights\b|\bkey services performed\b/i;

function eventsBelow(lines: readonly Line[], { said, named }: ReturnType<typeof lettersOf>): Event[] {
  const events: Event[] = [];
  let open: Event | undefined;
  for (const { line, field, ...bit } of labeled(lines)) {
    const [first = ''] = WITH_DAY.exec(bit.text) ?? [];
    const [on, rest] = [dayOf(first), bit.text.slice(first.length).trim()];
    if (isWhole(on) && (!field || field === 'day') && (!rest || standIn(rest))) {
      open = { line, day: on, isDated: true, sure: bit.sure, stand: rest ? { ...bit, text: standIn(rest)! } : undefined, source: [], told: [], items: [], lefts: [] };
      events.push(open);
    } else if (open) {
      const topic = itemsIn([bit])[0]?.topic;
      const stand = field === 'stand' ? bit.text : field ? undefined : standIn(bit.text);
      const isName = BELOW_NAME.test(bit.text) || isAddress(bit.text) || (open.told.length === 0 && topic === 'other');
      if (stand && !open.stand) open.stand = { ...bit, text: stand };
      else if (field === 'source' || (!field && isName)) open.source.push(bit);
      else if (field !== 'place' && topic !== 'aside') open.told.push(bit);
    }
  }
  return events.map((event) => ({ ...event, source: mended(event.source, named), items: itemsIn(mended(event.told, said)) }));
}

/** In a table that nobody understood, a day has something else beside it. */
const isRow = ({ cells }: Line): boolean =>
  cells.some(({ text }) => isWhole(dayOf(text))) && cells.some(({ text }) => !isWhole(dayOf(text)) && !LABEL.test(text) && !IS_HEADING.test(text) && !standIn(text) && !isPicture(text));

const LABEL = /^\W*(?:event |data )?(date|odometer|mileage|source|location|details?|comments?)(?: reading)?\b(?: *[-–—:]+ *| *$)/i;
const FIELDS: Record<string, 'day' | 'stand' | 'source' | 'place' | 'told' | undefined> = { date: 'day', odometer: 'stand', mileage: 'stand', source: 'source', location: 'place', detail: 'told', details: 'told', comment: 'told', comments: 'told' };

function labeled(lines: readonly Line[]): (Bit & { line: Line; field: (typeof FIELDS)[string] })[] {
  // A label can also stand above what it is for.
  let above: (typeof FIELDS)[string];
  return lines.flatMap((line) => line.cells.flatMap(({ text: whole, from, to }) => {
    const [label = '', word = ''] = LABEL.exec(whole) ?? [];
    const text = whole.slice(label.length).replace(PICTURE, '').trim();
    const field = FIELDS[word.toLowerCase()] ?? above;
    above = text ? undefined : field;
    return text ? [{ line, field, text, sure: isWords(text) ? legibility({ line, from, to }) : clearness({ line, from, to }) }] : [];
  }));
}
