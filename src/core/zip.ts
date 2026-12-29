import { files } from './files.ts';

/** ZIP files of up to 4 GB and 65,534 files. Beyond that they are built differently, which is called ZIP64. */

/** `packed` means that it may be fine, but is too large or built in a way that isn’t read here. */
export class CantUnzip extends Error {
  readonly why: 'damaged' | 'locked' | 'packed';
  constructor(why: CantUnzip['why'], about: string) {
    super(about);
    this.why = why;
  }
}
/** The core can't throw one itself, so it says what one would say. */
export function orCant<T>(answer: T | { $cant: CantUnzip['why']; about: string }): T {
  if (typeof answer === 'object' && answer !== null && '$cant' in answer) throw new CantUnzip(answer.$cant, answer.about);
  return answer as T;
}

const unzipped: (bytes: Uint8Array, most?: number) => Promise<Map<string, Uint8Array<ArrayBuffer>>> = files.later('zip', 'unzip');
/**
 * What is in a ZIP file, by path. Throws if it is damaged, locked or unpacks to more than `most` bytes. Folders and
 * paths that lead out of the archive are left out.
 */
export const unzip = async (bytes: Uint8Array, most?: number): Promise<Map<string, Uint8Array<ArrayBuffer>>> => orCant(await unzipped(bytes, most));

const zipped: (files: (readonly [path: string, bytes: Uint8Array])[]) => Uint8Array<ArrayBuffer> = files.of('zip', 'zip');
/** A ZIP file with these files in it. They aren't made smaller, because photos and PDFs already are. */
export const zip = (all: Iterable<readonly [path: string, bytes: Uint8Array]>): Uint8Array<ArrayBuffer> => zipped([...all]);
