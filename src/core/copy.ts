import { filePath, isReal, isRecordFile, only, paperPath, parseRecord, type GloveboxRecord } from './records.ts';
import { unzip, zip } from './zip.ts';

/** Everything in one file, for moving it to another device. */
export interface Copy {
  records: GloveboxRecord[];
  /** The files of the papers, by the id of their record. */
  files: ReadonlyMap<string, Uint8Array<ArrayBuffer>>;
}

type Packed = { ending: 'json'; content: string } | { ending: 'zip'; content: Uint8Array<ArrayBuffer> };

/** Without papers it is a text that every Glovebox can read. With them it is a ZIP file, laid out like the folder with the cars. */
export function packCopy({ records, files }: Copy): Packed {
  const papers = only(records, 'paper').flatMap((paper) => {
    const file = files.get(paper.id);
    return file ? [[paperPath(paper).join('/'), file] as const] : [];
  });
  if (papers.length === 0) return { ending: 'json', content: `${JSON.stringify({ glovebox: 1, records }, null, 1)}\n` };
  const encoder = new TextEncoder();
  const texts = records.map((record) => [filePath(record).join('/'), encoder.encode(`${JSON.stringify(record, null, 2)}\n`)] as const);
  return { ending: 'zip', content: zip([...texts, ...papers]) };
}

/** Far more than anybody's receipts, and still something a browser can hold. */
const MOST = 2_000_000_000;

/** `null` if the file isn't a copy. Broken and pretend records are left out. Throws if it is a ZIP file that can't be unpacked. */
export async function openCopy(content: Uint8Array): Promise<Copy | null> {
  if (!isZip(content)) return fromText(new TextDecoder().decode(content));
  // Somebody may also have packed the folder itself. Then everything in it is one step further down.
  const there = new Map([...(await unzip(content, MOST))].map(([path, file]) => [path.split('/').slice(-2).join('/'), file]));
  const decoder = new TextDecoder();
  const records = [...there].flatMap(([path, file]) => {
    const [folder, name] = path.split('/');
    const record = name !== undefined && isRecordFile(name) ? recordIn(decoder.decode(file)) : null;
    return record && isReal(record) && filePath(record)[0] === folder ? record : [];
  });
  if (records.length === 0) return null;
  const files = only(records, 'paper').flatMap((paper) => {
    const file = there.get(paperPath(paper).join('/'));
    return file ? [[paper.id, file] as const] : [];
  });
  return { records, files: new Map(files) };
}

/** By how it begins, whatever its name says. */
export const isZip = (content: Uint8Array): boolean => [0x50, 0x4b, 3, 4].every((byte, index) => content[index] === byte);

function fromText(text: string): Copy | null {
  const copy = parsed(text);
  if (typeof copy !== 'object' || copy === null || !('glovebox' in copy) || !('records' in copy) || !Array.isArray(copy.records)) return null;
  return { records: copy.records.map(parseRecord).filter((record) => record !== null).filter(isReal), files: new Map() };
}

const recordIn = (text: string): GloveboxRecord | null => parseRecord(parsed(text));

function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
