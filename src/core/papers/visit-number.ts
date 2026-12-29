import type { Said } from './paper.ts';
import { above, before, CLEAR, clearness, hasWords, LEGIBLE, piecesAt, says, saysLast, saysOnly, type Cell, type Label, type Line, type Place } from './visit-lines.ts';

/** The number of the invoice, by which the same paper is known again. */

interface Numbered extends Place {
  value: string;
  rank: number;
}

const NUMBER = /(?<![\w.,/$*-])\d{4,5}(?: \d{4,5}){2,4}(?! ?[\w/*]|[.,]\d)|(?<![\w#])#[A-Za-z\d]{4,8}(?!\w)|(?<![\w.,/$*-])[A-Z]{0,5}[-#]?\d[\dA-Z]*(?:-[\dA-Z]+){0,3}(?![\w/]|[.,]\d|\*)/g;
const NO = ['', ' no', ' number', ' num', ' nr', ' id', ' number is'];
const named = (...names: string[]) => saysLast(...names.flatMap((name) => NO.map((no) => name + no)));

const LABELS: readonly [rule: RegExp, rank: number][] = [
  [says('ro tag', 'ro no tag', 'tag ro'), 4],
  [says('orig', 'original invoice', 'original sale', 'original order', 'original receipt'), 0],
  [saysLast('customer', 'customer no', 'customer number', 'cust no', 'account', 'account no', 'acct', 'phone', 'fax', 'tel', 'store', 'store no', 'auth', 'auth no', 'approval', 'tag no', 'tag', 'stock no', 'po no', 'po', 'license no', 'check no', 'member', 'card', 'ref', 'epa no', 'tax id', 'lic no'), 0],
  [named('invoice', 'inv', 'tax invoice'), 5],
  [named('repair order', 'ro', 'r o', 'work order', 'wo', 'w o', 'service order'), 4],
  [named('order', 'ticket', 'tkt', 'receipt', 'job', 'bill', 'estimate', 'quote', 'quotation', 'document', 'doc', 'sale', 'ref no', 'report', 'certificate', 'cert', 'test code', 'agreement', 'contract'), 3],
  [named('transaction', 'trans', 'tran', 'trn', 'trx', 'txn', 'reference', 'policy'), 2],
  [saysOnly('no', 'number', 'nr'), 1],
];
/** What others charged the shop has the number of their own invoice, and so has each row in a table of it. */
const OF_OTHERS = says('vendor', 'supplier', 'sublet');
/** 'Rechecked our work from invoice #4410' is about another paper. With its number, this one would pass for a copy of that. */
const OF_ANOTHER = /(?<!\b(?:pa(?:id|yment|y)|deposit|received|bill(?:ed)?|sold|ship(?:ped)?|copy|duplicate|reprint|date|total|amount|balance|number)[^a-z]{1,3})\b(?:on|of|from|see|per|under|to|by|with|their|previous|prior|last|earlier|another|old)\s+(?:(?:the|our|an?|your|same)\s+)?(?:(?:(?:tax|repair|work|service)\s+)?(?:invoice|order|ticket|receipt|estimate|quote|job|bill)|inv|r\.? ?o|w\.? ?o|tkt)\.?(?:\s*(?:no|number|num|nr|id))?[^a-z]*$/i;
/** With so many words before it, a number stands in a sentence. */
const TOLD = 5;
const REFERENCE = /^\W*ref(?:erence|er)?\b/i;

export function numberOf(lines: readonly Line[]): Said<string> | undefined {
  const found = lines.flatMap((line) => [...line.text.matchAll(NUMBER)].flatMap((match): Numbered[] => {
    const place = { line, from: match.index, to: match.index + match[0].length };
    const value = asNumber(match[0]);
    const isLong = (isCode(place) || value.replace(/\D/g, '').length >= 3) && value.length <= 24 && !/^0{3,}\d{1,2}$|^\d{1,2}W\d/.test(value) && !isPhone(line.text.slice(Math.max(0, place.from - 6), place.to)) && !ZIP.test(line.text.slice(0, place.to));
    const rank = isLong ? rankOf(lines, place) : 0;
    return rank > 0 ? [{ ...place, value, rank }] : [];
  }));
  const [best] = found.sort((a, b) => b.rank - a.rank || a.line.at - b.line.at);
  if (!best) return undefined;
  const rivals = [...new Set(found.filter(({ rank, value }) => rank === best.rank && value !== best.value).map(({ value }) => value))];
  const isAgain = found.some((one) => one !== best && one.value === best.value);
  // '-448210' on a photo was 'I-448210' before.
  const isCut = best.line.isPhoto && best.line.text[best.from] === '-';
  const sure = best.rank > 1 && rivals.length === 0 && !isCut && clearness(best) > (isAgain ? LEGIBLE : CLEAR);
  return { value: best.value, from: piecesAt(best), sure, ...(rivals.length > 0 && { or: rivals }) };
}

const isPhone = (text: string): boolean => /\d{3}\)? ?[-.]? ?\d{3}-\d{4}$/.test(text);
/** 'Tucson, AZ 85713', also in two columns. */
const ZIP = /, ?[A-Z]{2},?\s+\d{5}$/;

function rankOf(lines: readonly Line[], place: Place): number {
  const own = place.line.cells.find(({ from, to }) => from <= place.from && place.to <= to);
  // '7700 US Highway 555' next to the word INVOICE is where the shop is, and so is 'Coyote Wells, AZ 85998' below it.
  const isAlone = !own || !hasWords(place.line.text.slice(place.to, own.to));
  const isFirst = !own || !hasWords(place.line.text.slice(own.from, place.from));
  for (const label of [before(place), isFirst ? above(lines, place) : null]) {
    if (label && isFilled(label, own)) continue;
    if (label && !isAlone && (label.where === 'above' || label.place.from < own.from)) continue;
    const rank = label && LABELS.find(([rule]) => rule.test(label.shape))?.[1];
    if (rank === 1) return isPrinted(place, own) ? 2 : 1;
    if (rank && label && OF_ANOTHER.test(label.text)) return 0;
    if (rank && label && (OF_OTHERS.test(label.where === 'above' ? label.place.line.shape : label.shape) || isTold(label))) return Math.min(rank, 2);
    if (rank !== undefined && rank !== null) return rank;
  }
  if (isPrinted(place, own)) return 2;
  // Dealers print the number above the big word INVOICE, without a name.
  if (own?.from !== place.from || own.to !== place.to) return 0;
  return isAboveInvoice(lines, place) ? 5 : isCode(place) ? 2 : 0;
}

const isTold = ({ text, where }: Label): boolean => where === 'before' && (REFERENCE.test(text) || (text.match(/[A-Za-z]{2,}/g)?.length ?? 0) > TOLD);

/** 'CUSTOMER #: 40871' in the column before has its number already, and so has 'JOB # 4', with or without a count behind it. */
const isFilled = ({ where, place }: Label, own: Cell | undefined): boolean => where === 'before' && !!own && place.to < own.from && /[#:]\s*[A-Z-]{0,3}\d[\w-]*(?:\t\d{1,2})?\W*$/.test(place.line.text.slice(place.from, own.from));

/** Forms have their number at the top: 'No. 70331' */
const isPrinted = ({ line, from, to }: Place, own: Cell | undefined): boolean => line.at < 8 && to === line.text.length && /^\W*n(?:[or]|umber|um)?\W*$/i.test(line.text.slice(own?.from ?? 0, from));

/** Some registers only print '#QX7e' next to the time. */
const isCode = ({ line, from, to }: Place): boolean => /^#[A-Za-z\d]{4,8}$/.test(line.text.slice(from, to)) && /\d:\d\d/.test(line.text);

const INVOICE = saysOnly('invoice');

function isAboveInvoice(lines: readonly Line[], { line, from }: Place): boolean {
  const own = line.cells.find((cell) => cell.from === from)!;
  return lines.slice(line.at + 1, line.at + 4).some((other) => other.page === line.page && other.middle - line.middle < 3 * line.height && other.cells.some((cell) => INVOICE.test(other.shape.slice(cell.from, cell.to)) && cell.right > own.left - 0.05 && cell.left < own.right + 0.05));
}

/** Behind its letters, a number has none that look like digits. */
const asNumber = (text: string): string => text.replace(/^[#-]/, '').replace(/(?<=\d)[OIlSB]+(?=\d|$)/g, (signs) => [...signs].map((sign) => ({ O: '0', S: '5', B: '8' })[sign] ?? '1').join(''));
