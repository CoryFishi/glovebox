/** How Excel shows a number. */

const MONEY = '"$"#,##0';
const COLUMN = (sign: string, digits: string) => `_(${sign}* ${digits}_);_(${sign}* \\(${digits}\\);_(${sign}* "-"??_)`;

/** The formats a file only gives the number of. */
export const FORMATS: Readonly<Record<number, string>> = {
  1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00',
  5: `${MONEY};(${MONEY})`, 6: `${MONEY};(${MONEY})`, 7: `${MONEY}.00;(${MONEY}.00)`, 8: `${MONEY}.00;(${MONEY}.00)`,
  9: '0%', 10: '0.00%', 11: '0.00E+00', 12: '# ?/?', 13: '# ??/??',
  14: 'm/d/yyyy', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm AM/PM', 19: 'h:mm:ss AM/PM', 20: 'h:mm', 21: 'h:mm:ss', 22: 'm/d/yyyy h:mm',
  37: '#,##0;(#,##0)', 38: '#,##0;(#,##0)', 39: '#,##0.00;(#,##0.00)', 40: '#,##0.00;(#,##0.00)',
  41: COLUMN('', '#,##0'), 42: COLUMN('$', '#,##0'), 43: COLUMN('', '#,##0.00'), 44: COLUMN('$', '#,##0.00'),
  45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mm:ss', 48: '##0.0E+0', 49: '@',
};

/** Text in quotes or behind a backslash, a gap as wide as a letter, what fills the cell, a color or a currency. */
const ASIDE = /"([^"]*)"|\\(.)|_.|\*.|\[\$([^\]-]*)[^\]]*\]|\[[^\]]*\]/g;

/** A number as this format shows it. A day comes as '2026-12-27', whatever the format makes of it. */
export function shownAs(format: string, value: number, from1904 = false): string {
  if (!Number.isFinite(value)) return '';
  const sections = format.replace(new RegExp(`${ASIDE.source}|;`, 'g'), (part) => (part === ';' ? '\n' : part)).split('\n');
  const [section, isNegative] = sectionFor(value, sections);
  const isLong = /\[(h+|m+|s+)\]/i.test(section);
  const letters = section.replace(ASIDE, '').replace(/general|am\/pm|a\/p/gi, '');
  if (isLong) return clockOf(Math.round(value * 86_400));
  if (/[ymdhs]/i.test(letters)) return momentOf(value, letters.toLowerCase(), from1904);
  return (isNegative ? '-' : '') + numberOf(section, Math.abs(value));
}

/** Which part of the format is for this number, and whether it still needs a minus. */
function sectionFor(value: number, sections: readonly string[]): [section: string, isNegative: boolean] {
  const [first = '', second, third] = sections;
  const isMeant = (section: string) => {
    const [, sign, limit] = /\[([<>=]+)(-?[\d.]+)\]/.exec(section) ?? [];
    if (!sign) return null;
    const difference = value - Number(limit);
    return (sign.includes('=') && difference === 0) || (sign.includes('<') && difference < 0) || (sign.includes('>') && difference > 0);
  };
  if (isMeant(first) !== null) return [isMeant(first) ? first : (second !== undefined && isMeant(second) !== false ? second : third) ?? 'General', value < 0];
  if (value < 0 && second !== undefined) return [second, false];
  return [(value === 0 ? third : undefined) ?? first, value < 0];
}

function numberOf(section: string, value: number): string {
  const digits = section.replace(ASIDE, '');
  // Nobody loses anything if '7 1/2' comes as 7.5.
  if (/e[+-]|[?#0]\s*\/\s*[?#0\d]/i.test(digits)) return generalOf(value);
  if (/general|@/i.test(digits)) return textAround(section, generalOf(value));
  if (!/[0#?]/.test(digits)) return textAround(section, '');

  const [whole = '', part = ''] = digits.replace(/[^0#?.,]/g, '').split('.', 2);
  const places = part.replaceAll(',', '');
  const thousands = /,*$/.exec(whole)![0].length;
  const scaled = (value * 100 ** (digits.match(/%/g)?.length ?? 0)) / 1000 ** thousands;
  // A computer keeps 1.005 as a little less, but Excel rounds it up.
  const rounded = Math.round(Number((scaled * 10 ** places.length).toPrecision(15))).toFixed(0).padStart(places.length + 1, '0');
  const zeros = /0/.test(whole) ? whole.replaceAll(',', '').slice(whole.replaceAll(',', '').indexOf('0')).length : 0;
  const before = rounded.slice(0, rounded.length - places.length).replace(/^0+/, '').padStart(zeros, '0');
  const behind = rounded.slice(rounded.length - places.length);
  const needed = places.lastIndexOf('0') + 1;
  const shown = behind.slice(0, needed) + behind.slice(needed).replace(/0+$/, '');
  const grouped = /[0#?],+[0#?]/.test(whole) ? before.replace(/\B(?=(\d{3})+$)/g, ',') : before;
  return textAround(section, grouped, shown && `.${shown}`);
}

/** The number goes to where the format has its digits. In '(###) ###-####' they stand apart. */
function textAround(section: string, before: string, behind = ''): string {
  const pieces = Array.from(section.matchAll(new RegExp(`${ASIDE.source}|general|[0#?@]|(.)`, 'gi')));
  const isDigit = ([piece]: RegExpMatchArray) => /^(general|[0#?@])/i.test(piece);
  const point = pieces.findIndex(([piece]) => piece === '.');
  const last = pieces.findLastIndex((piece, index) => isDigit(piece) && (point < 0 || index < point));
  const spots = pieces.flatMap((piece, index) => (isDigit(piece) && index <= last ? [index] : []));
  const isApart = !before.includes(',') && pieces.slice(spots[0] ?? 0, last).some((piece) => !isDigit(piece) && piece[0] !== ',');
  let rest = before;
  const digits = new Map<number, string>();
  for (const spot of spots.toReversed()) {
    const isFirst = spot === spots[0];
    digits.set(spot, isFirst || !isApart ? (isFirst ? rest : '') : rest.slice(-1));
    if (isApart && !isFirst) rest = rest.slice(0, -1);
  }
  const text = pieces.map((piece, index) => {
    const [all, quoted, escaped, currency, other] = piece;
    if (index === last) return (digits.get(index) ?? '') + behind;
    if (digits.has(index)) return digits.get(index)!;
    if (isDigit(piece) || all === '.' || all === ',') return '';
    return quoted ?? escaped ?? currency ?? other ?? (all.startsWith('_') ? ' ' : '');
  }).join('');
  return (last < 0 && point >= 0 ? text + behind : text).trim();
}

/** Without a format, Excel shows no more than eleven digits. */
const generalOf = (value: number) => String(Number.isInteger(value) ? value : Number(value.toPrecision(11)));

/** What a format shows of a moment. Excel makes the first of March from 'Mar 2024', so nobody has written that day. */
function momentOf(value: number, letters: string, from1904: boolean): string {
  const seconds = Math.round(value * 86_400);
  const days = Math.floor(seconds / 86_400);
  const clock = clockOf(seconds - days * 86_400);
  const hasClock = /[hs]/.test(letters);
  if (hasClock && !/[yd]/.test(letters)) return clock;

  // Excel believes that there was a February 29, 1900.
  const start = from1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, days < 60 ? 31 : 30);
  const at = new Date(start + days * 86_400_000);
  if (days < 0 || Number.isNaN(at.getTime()) || at.getUTCFullYear() > 9999) return generalOf(value);
  const day = at.toISOString().slice(0, 10);
  if (!letters.includes('d') && day.endsWith('-01')) return letters.includes('m') || !day.endsWith('-01-01') ? day.slice(0, 7) : day.slice(0, 4);
  return hasClock && clock !== '00:00' ? `${day} ${clock}` : day;
}

const clockOf = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};
