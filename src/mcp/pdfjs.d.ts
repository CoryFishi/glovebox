/** The part of pdf.js that decodes pictures comes without types. */
declare module 'pdfjs-dist/legacy/image_decoders/pdf.image_decoders.mjs' {
  export class JpegImage {
    constructor(options: { colorTransform: number });
    parse(bytes: Uint8Array): void;
    readonly width: number;
    readonly height: number;
    readonly numComponents: number;
    getData(size: { width: number; height: number }): Uint8Array;
  }
}
