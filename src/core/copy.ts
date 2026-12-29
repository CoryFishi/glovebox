import { files } from './files.ts';
import type { GloveboxRecord } from './records.ts';
import { orCant } from './zip.ts';

/** Everything in one file, for moving it to another device. */
export interface Copy {
  records: GloveboxRecord[];
  /** The files of the papers, by the id of their record. */
  files: ReadonlyMap<string, Uint8Array<ArrayBuffer>>;
}
type Packed = {
  ending: 'json';
  content: string;
} | {
  ending: 'zip';
  content: Uint8Array<ArrayBuffer>;
};
/** Without papers it is a text that every Glovebox can read. With them it is a ZIP file, laid out like the folder with the cars. */
export const packCopy: ({ records, files }: Copy) => Packed = files.of('copy', 'packCopy');

const opened: (content: Uint8Array) => Promise<Copy | null> = files.later('copy', 'openCopy');
/** `null` if the file isn't a copy. Broken and pretend records are left out. Throws if it is a ZIP file that can't be unpacked. */
export const openCopy = async (content: Uint8Array): Promise<Copy | null> => orCant(await opened(content));

/** By how it begins, whatever its name says. */
export const isZip = (content: Uint8Array): boolean => [0x50, 0x4b, 3, 4].every((byte, index) => content[index] === byte);
