import { pathsIn } from '../zip.ts';

/** What a file is, told from its content. A name can be wrong, and photos from a phone often have none. */

/** Whoever wants to keep a larger one has something else than a paper. */
export const LARGEST = 50 * 1024 * 1024;

export const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const isSpreadsheet = (type: string): boolean => type === XLSX || type === 'text/csv';

/** Every letter stands for one byte, so bytes can be searched like a text. */
export function letters(bytes: Uint8Array): string {
  let text = '';
  for (let at = 0; at < bytes.length; at += 8192) text += String.fromCharCode(...bytes.subarray(at, at + 8192));
  return text;
}

export const bytesOf = (letters: string): Uint8Array<ArrayBuffer> => Uint8Array.from(letters, (letter) => letter.charCodeAt(0));

const STARTS: readonly [start: RegExp, type: string][] = [
  [/^\xff\xd8\xff/, 'image/jpeg'],
  [/^\x89PNG\r\n\x1a\n/, 'image/png'],
  [/^RIFF[^]{4}WEBP/, 'image/webp'],
  [/^GIF8/, 'image/gif'],
  [/^BM[^]{4}\0{4}/, 'image/bmp'],
  [/^(\xff\x0a|\0\0\0\x0cJXL )/, 'image/jxl'],
  // An AVIF often calls itself 'mif1' as well, so it has to come first.
  [/^[^]{4}ftyp[^]{0,48}avi[fs]/, 'image/avif'],
  [/^[^]{4}ftyp(hei|hev|mif1|msf1)/, 'image/heic'],
  // Some programs put a few lines before the PDF.
  [/^[^]{0,1024}%PDF-/, 'application/pdf'],
];

/** 'locked' for an Excel file with a password, 'unknown' for what nobody here can open. The name only helps where texts look alike. */
export function typeOf(bytes: Uint8Array, name = ''): string {
  const start = letters(bytes.subarray(0, 1100));
  // This comes first, because a PDF that lies in a ZIP file can stand right at its beginning.
  if (start.startsWith('PK\x03\x04')) return isWorkbook(bytes) ? XLSX : 'unknown';
  const known = STARTS.find(([is]) => is.test(start));
  if (known) return known[1];
  if (start.startsWith('\xd0\xcf\x11\xe0')) return letters(bytes).includes([...'EncryptedPackage'].join('\0')) ? 'locked' : 'unknown';
  const text = textOf(bytes);
  if (text === null || text.startsWith('{\\rtf')) return 'unknown';
  if (isMail(text)) return 'message/rfc822';
  if (/^\s*(<\?xml[^>]*>\s*)?(<!--[^]*?-->\s*)*<(!doctype html|html|head|body|table|div|meta)\b/i.test(text)) return 'text/html';
  if (/^\s*<(\?xml|svg)\b/i.test(text)) return 'unknown';
  return /\.(csv|tsv)$/i.test(name) || isTable(text) ? 'text/csv' : 'text/plain';
}

/** A ZIP file that has a spreadsheet lying in it isn’t one itself. */
function isWorkbook(bytes: Uint8Array): boolean {
  try {
    return pathsIn(bytes).some((path) => /^xl\/workbook/i.test(path));
  } catch {
    // What is in it stands at its end, so half a file has no such list.
    return letters(bytes).includes('xl/workbook');
  }
}

/** `null` if it isn't a text at all. */
export function textOf(bytes: Uint8Array, charset?: string): string | null {
  const text = decoded(bytes, charset);
  const odd = text.match(/[\0-\x08\x0e-\x1a\x1c-\x1f\ufffd]/g)?.length ?? 0;
  return odd > text.length / 100 ? null : text;
}

function decoded(bytes: Uint8Array, charset: string | undefined): string {
  const [first, second, , fourth] = bytes;
  if (first === 0xfe && second === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  // Excel and Notepad call this 'Unicode'. Some programs leave out its mark.
  if ((first === 0xff && second === 0xfe) || (second === 0 && fourth === 0)) return new TextDecoder('utf-16le').decode(bytes);
  for (const name of ['utf-8', charset]) {
    try {
      return new TextDecoder(name, { fatal: true }).decode(bytes);
    } catch {
      // The next one may fit.
    }
  }
  return new TextDecoder('windows-1252').decode(bytes);
}

/** A saved e-mail starts with lines such as 'From: …', and an empty line ends them. */
function isMail(text: string): boolean {
  const [head = ''] = text.trimStart().split(/\r?\n\r?\n/, 1);
  const names = head.match(/^[\w-]+(?=:)/gm)?.map((name) => name.toLowerCase()) ?? [];
  const typical = ['from', 'to', 'subject', 'date', 'received', 'message-id', 'return-path'].filter((name) => names.includes(name));
  return names.includes('mime-version') ? typical.length >= 1 : names.includes('message-id') && typical.length >= 3;
}

/** Cells somebody copied out of a spreadsheet have tabs between them. Sentences have commas too, but not the same number in every line. */
function isTable(text: string): boolean {
  const lines = text.split(/\r?\n/).filter((line) => line.trim()).slice(0, 60);
  return [['\t', 2], [',', 3], [';', 3]].some(([mark, least]) => {
    const counts = lines.map((line) => line.replace(/"[^"]*"/g, '').split(mark as string).length);
    const usual = counts.toSorted((a, b) => a - b)[counts.length >> 1] ?? 0;
    return usual >= Number(least) && lines.length >= Number(least) && counts.filter((count) => count === usual).length >= counts.length * 0.8;
  });
}
