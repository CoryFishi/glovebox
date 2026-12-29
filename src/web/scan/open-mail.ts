import { bytesOf, letters, textOf, typeOf, XLSX } from '../../core/papers/file-type.ts';
import { textOfHtml } from './open-html.ts';

/** A mail, or a part of one. */
interface Part {
  head: Map<string, string>;
  type: string;
  /** Every letter stands for one byte. */
  body: string;
}

/** The invoice that came with a mail. It matters more than what the mail says. */
export function attachedTo(mail: Uint8Array): File | undefined {
  const parts = leavesOf(mailOf(letters(mail)));
  const files = parts.map((part) => {
    const file = contentOf(part);
    const name = decoded(parameter(part, 'content-disposition', 'filename') ?? parameter(part, 'content-type', 'name') ?? 'attachment');
    return { file, name, type: typeOf(file, name) };
  });
  const attached =
    files.filter(({ type }) => type === 'application/pdf').sort((a, b) => Number(BILL.test(b.name)) - Number(BILL.test(a.name)))[0] ??
    files.find(({ type }) => type === XLSX || type === 'text/csv') ??
    // Small pictures are logos. A large one is a photo of the receipt, unless the mail has the prices itself.
    files.find(({ type, file }) => type.startsWith('image/') && file.length > 100_000 && !/\d[.,]\d\d\b/.test(textIn(parts)));
  return attached && new File([attached.file], attached.name);
}

export function textOfMail(mail: Uint8Array): string {
  const whole = mailOf(letters(mail));
  const said = (name: string) => decoded(whole.head.get(name) ?? '');
  const day = /(\d{1,2}) ([A-Z][a-z]{2}) (\d{4})/.exec(said('date'));
  return [`From: ${said('from')}`, ...(day ? [`Date: ${day[2]} ${day[1]}, ${day[3]}`] : []), `Subject: ${said('subject')}`, '', textIn(leavesOf(whole))].join('\n');
}

const BILL = /invoice|receipt|repair|service|order|statement|bill|rechnung|factur|recibo/i;

function partOf(raw: string): Part {
  // Parts of a mail may leave out their head, and then they start with the empty line that would end it.
  const [, head = '', body = ''] = /^(?:\r?\n|([^]*?)\r?\n\r?\n)([^]*)$/.exec(raw) ?? [raw, raw];
  const lines = head.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/);
  const names = new Map(lines.map((line) => [line.slice(0, Math.max(0, line.indexOf(':'))).toLowerCase(), line.slice(line.indexOf(':') + 1).trim()]));
  return { head: names, type: (names.get('content-type') ?? 'text/plain').split(';')[0]!.trim().toLowerCase(), body };
}

const mailOf = (raw: string) => partOf(raw.trimStart());

const parameter = ({ head }: Part, name: string, key: string) => {
  const [, quoted, plain] = new RegExp(`;\\s*${key}\\*?\\s*=\\s*(?:"([^"]*)"|([^;\\s]*))`, 'i').exec(head.get(name) ?? '') ?? [];
  return quoted ?? plain;
};

/** All parts that don't consist of others. */
function leavesOf(part: Part, depth = 0): Part[] {
  const boundary = parameter(part, 'content-type', 'boundary');
  if (depth > 9) return [];
  if (part.type === 'message/rfc822') return leavesOf(mailOf(part.body), depth + 1);
  if (!part.type.startsWith('multipart/') || !boundary) return [part];
  const parts = `\n${part.body}`.split(`\n--${boundary}`).slice(1).filter((one) => !one.startsWith('--')).map((one) => leavesOf(partOf(one.replace(/^[ \t]*\r?\n/, '')), depth + 1));
  // The same in several ways, the best at the end.
  if (part.type !== 'multipart/alternative') return parts.flat();
  return parts.findLast((leaves) => leaves.some(({ type }) => type === 'text/html')) ?? parts.at(-1) ?? [];
}

function contentOf({ head, body }: Part): Uint8Array<ArrayBuffer> {
  const coding = head.get('content-transfer-encoding')?.toLowerCase();
  if (coding === 'quoted-printable') return bytesOf(unquoted(body.replace(/=[ \t]*\r?\n/g, '')));
  if (coding !== 'base64') return bytesOf(body);
  const clean = body.replace(/[^A-Za-z0-9+/]/g, '');
  return bytesOf(atob(clean.slice(0, clean.length - (clean.length % 4 === 1 ? 1 : 0))));
}

const unquoted = (text: string) => text.replace(/=([0-9A-F]{2})/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16)));

const textIn = (parts: readonly Part[]) =>
  parts
    .filter(({ type, head }) => type.startsWith('text/') && !/^attachment/i.test(head.get('content-disposition') ?? ''))
    .map((part) => {
      const text = textOf(contentOf(part), parameter(part, 'content-type', 'charset')) ?? '';
      return part.type === 'text/html' ? textOfHtml(text) : text;
    })
    .join('\n\n');

/** '=?utf-8?Q?Caf=C3=A9?=' stands for 'Café'. Some mails have it there as it is. */
const decoded = (raw: string) =>
  (textOf(bytesOf(raw)) ?? raw).replace(/(\?=)\s+(?==\?)/g, '$1').replace(/=\?([\w-]+)\?([bq])\?([^?]*)\?=/gi, (_, charset: string, coding: string, said: string) =>
    textOf(bytesOf(coding.toLowerCase() === 'b' ? atob(said) : unquoted(said.replace(/_/g, ' '))), charset) ?? '',
  );
