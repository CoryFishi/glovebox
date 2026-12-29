import { papers } from '../papers.ts';

/** What a file is, told from its content. A name can be wrong, and photos from a phone often have none. */
/** Whoever wants to keep a larger one has something else than a paper. */
export const LARGEST = 50 * 1024 * 1024;
export const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const isSpreadsheet: (type: string) => boolean = papers.of('papers/file-type', 'isSpreadsheet');
/** Every letter stands for one byte, so bytes can be searched like a text. */
export const letters: (bytes: Uint8Array) => string = papers.of('papers/file-type', 'letters');
export const bytesOf: (letters: string) => Uint8Array<ArrayBuffer> = papers.of('papers/file-type', 'bytesOf');
/** 'locked' for an Excel file with a password, 'unknown' for what nobody here can open. The name only helps where texts look alike. */
export const typeOf: (bytes: Uint8Array, name?: string) => string = papers.of('papers/file-type', 'typeOf');
/** `null` if it isn't a text at all. */
export const textOf: (bytes: Uint8Array, charset?: string) => string | null = papers.of('papers/file-type', 'textOf');
