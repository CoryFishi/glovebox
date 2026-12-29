import type { Row } from './paper.ts';
import { linesOf, says, saysOnly, type Line } from './visit-lines.ts';

/** Some programs of garages print two tables side by side, the parts on the left and the work on the right, each with prices of its own. Quick lubes have a checklist beside the bill. */

const PARTS = says('part description', 'parts description', 'description of parts', 'part number', 'part no', 'parts');
// 'Labor' alone can be a column of the same table.
const WORK = says('labor description', 'labour description', 'description of labor', 'labor performed', 'work performed', 'description of work', 'services performed');
const CHECKS = says('checklist', 'check list');
const BILL = saysOnly('description', 'item', 'items', 'service', 'services');
const PRICE = says('ext', 'extended', 'extension', 'amount', 'total', 'price', 'sale', 'list', 'charge', 'cost', 'net');
/** Below the tables, the lines go right across again. */
const END = says('estimate', 'subtotal', 'sub total', 'total', 'tax', 'supplies');

const EARLIER = says('service history', 'vehicle history', 'maintenance history', 'repair history', 'visit history', 'previous services', 'past services', 'prior services', 'previous visits', 'past visits', 'prior visits');
const DAY = /^\W?\d{1,2}[/-]\d{1,2}[/-](?:\d{4}|\d\d)(?!\d)/;

/** Quick lubes print the last visits of the car on the bill of the new one. Their days and miles say nothing about this one. */
export function withoutEarlier(rows: readonly Row[]): readonly Row[] {
  const lines = linesOf(rows);
  const dayIn = ({ cells, digits }: Line) => cells.find(({ from, to }) => DAY.test(digits.slice(from, to)));
  const title = lines.find(({ cells, shape }) => cells.some(({ from, to, text }) => text.split(' ').length < 5 && EARLIER.test(shape.slice(from, to))));
  const first = title && lines.slice(title.at + 1, title.at + 4).find((line) => line.page === title.page && dayIn(line));
  const left = first && dayIn(first)!.left;
  if (!first || left === undefined) return rows;
  const next = lines.slice(first.at).findIndex((line) => line.page !== first.page || Math.abs((dayIn(line)?.left ?? -1) - left) > 0.03);
  const end = next < 0 ? lines.length : first.at + next;
  // A list of visits is all that some papers are.
  const isBill = lines.some((line) => (line.at < title.at || line.at >= end) && /\d[/-]\d{1,2}[/-]\d/.test(line.digits));
  return isBill && end - first.at > 1 ? rows.flatMap((row, at) => (at > title.at && at < end ? (halvesOf(row, left - 0.02)[0] ?? []) : row)) : rows;
}

/** The same rows, but where two tables stand side by side, first all of the left one and then all of the right one. */
export function apart(rows: readonly Row[]): readonly Row[] {
  const lines = linesOf(rows);
  const head = lines.find((line) => edgeOf(line, lines[line.at + 1]) !== undefined);
  if (!head) return rows;
  const isBeside = CHECKS.test(head.shape);
  let edge = edgeOf(head, lines[head.at + 1])!;
  let end = head.at;
  const [left, right]: [Row[], Row[]] = [[], []];
  for (const { page, shape, pieces } of lines.slice(head.at)) {
    const isInside = page === head.page && !pieces.some(({ x, width }) => x < edge - 0.02 && x + width > edge + 0.01) && (end === head.at || isBeside || !END.test(shape));
    if (!isInside) break;
    // On a photo, a column doesn't stand upright.
    edge = pieces.find(({ x }) => Math.abs(x - edge) < 0.02)?.x ?? edge;
    const [one, other] = halvesOf(rows[end]!, edge - 0.01);
    if (one) left.push(one);
    if (other) right.push(other);
    end += 1;
  }
  return left.length > 1 && right.length > 1 ? [...rows.slice(0, head.at), ...left, ...right, ...rows.slice(end)] : rows;
}

/** Where the second table begins, if this is the line above two of them. */
function edgeOf({ cells, shape }: Line, next: Line | undefined): number | undefined {
  const is = (rule: RegExp) => cells.findIndex(({ from, to }) => rule.test(shape.slice(from, to)));
  const hasPrice = (from: number, to?: number) => cells.slice(from, to).some((cell) => PRICE.test(shape.slice(cell.from, cell.to)));
  const [checks, bill] = [is(CHECKS), is(BILL)];
  if (checks >= 0 && bill > checks && hasPrice(bill + 1)) {
    const own = cells[bill]!;
    // A heading in the middle of its column begins further right than what stands below it.
    return Math.min(own.left, next?.cells.find(({ left, right }) => left < own.right && right > own.left)?.left ?? 1);
  }
  const [one, other] = [is(PARTS), is(WORK)].sort((a, b) => a - b) as [number, number];
  return one >= 0 && one !== other && hasPrice(one + 1, other) && hasPrice(other + 1) ? cells[other]!.left : undefined;
}

function halvesOf({ page, text, pieces }: Row, edge: number): [Row | undefined, Row | undefined] {
  const count = pieces.filter(({ x }) => x < edge).length;
  const end = pieces.slice(0, count).reduce((sum, piece) => sum + piece.text.length + 1, 0);
  return [
    count > 0 ? { page, text: text.slice(0, end - 1), pieces: pieces.slice(0, count) } : undefined,
    count < pieces.length ? { page, text: text.slice(end), pieces: pieces.slice(count) } : undefined,
  ];
}
