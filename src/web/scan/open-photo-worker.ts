import type { Ask } from './open-photo.ts';
import { flatSize, laidFlat, type Corners } from './open-cut.ts';
import { findSheet, type Sheet } from './open-sheet.ts';

/** How long a photo may be once it is kept, and how large its file. */
const KEPT = 3200;
const KEPT_BYTES = 700_000;
/** A long screenshot stays at least this wide, so it can still be read. Safari may refuse one with more than 16.7 million pixels, though. */
const WIDE = 800;
const LONGEST = 16_383;
/** A longer photo is made smaller while it is decoded, by an eighth, two eighths and so on. */
const DECODED = 4032;
/** What a sheet is looked for in. */
const SMALL = 512;
/** Screenshots come as these. They show no paper on a table. */
const SCREENSHOT = /png|gif|bmp/;

/** The photo as it is kept: upright, cut out and straight. */
let paper: OffscreenCanvas;
/** Whether something of Glovebox is missing. The photo may be fine then. */
let isMissing = false;

addEventListener('message', async ({ data }: MessageEvent<Ask & { port: MessagePort }>) => {
  try {
    const answer = data.do === 'open' ? await open(data) : data.do === 'draw' ? scaled(paper, data.longest).transferToImageBitmap() : await keep(data.turned);
    data.port.postMessage({ answer }, answer instanceof ImageBitmap ? [answer] : []);
  } catch (error) {
    data.port.postMessage({ error: String(error), isMissing });
  }
});

async function open({ photo, type, heic }: Extract<Ask, { do: 'open' }>): Promise<void> {
  const picture = await decoded(photo, type, heic);
  const sheet = SCREENSHOT.test(type) ? null : findSheet(pixelsOf(scaled(picture, SMALL)));
  const slim = Math.max(picture.width, picture.height) / Math.min(picture.width, picture.height);
  paper = sheet ? flattened(picture, sheet) : scaled(picture, Math.min(LONGEST, Math.max(KEPT, slim * WIDE)));
  picture.close();
}

/** Only the sheet, and straight. */
function flattened(picture: ImageBitmap, sheet: Sheet): OffscreenCanvas {
  const corners = sheet.map(({ x, y }) => ({ x: x * picture.width, y: y * picture.height })) as unknown as Corners;
  const flat = flatSize(corners, picture);
  const scale = Math.min(1, KEPT / Math.max(flat.width, flat.height));
  const part = partWith(corners, picture);
  const photo = pixelsOf(scaled(picture, Math.max(part.width, part.height) * scale, part));
  const inPart = corners.map(({ x, y }) => ({ x: ((x - part.x) * photo.width) / part.width, y: ((y - part.y) * photo.height) / part.height })) as unknown as Corners;
  return canvasOf(laidFlat(photo, inPart, { width: Math.round(flat.width * scale), height: Math.round(flat.height * scale) }));
}

/** The part of a picture with all four corners. The rest would only take memory. */
function partWith(corners: Corners, { width, height }: ImageBitmap): DOMRectReadOnly {
  const [xs, ys] = [corners.map(({ x }) => x), corners.map(({ y }) => y)];
  const [x, y] = [Math.max(0, Math.floor(Math.min(...xs))), Math.max(0, Math.floor(Math.min(...ys)))];
  return new DOMRectReadOnly(x, y, Math.min(width, Math.ceil(Math.max(...xs))) - x, Math.min(height, Math.ceil(Math.max(...ys))) - y);
}

async function decoded(photo: Blob, type: string, heic: string): Promise<ImageBitmap> {
  if (type === 'image/jpeg' && 'ImageDecoder' in globalThis) {
    const decoder = new ImageDecoder({ data: photo.stream(), type, desiredWidth: DECODED, desiredHeight: DECODED });
    const { image } = await decoder.decode();
    let picture = await createImageBitmap(image);
    if (picture.width !== image.displayWidth) {
      // Without a graphics card, Chrome may squeeze a photo that was taken upright into the size it has lying down. Drawing it takes longer.
      picture.close();
      const [canvas, context] = canvasFor(image.displayWidth, image.displayHeight);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      picture = canvas.transferToImageBitmap();
    }
    image.close();
    decoder.close();
    return picture;
  }
  try {
    return await createImageBitmap(photo);
  } catch (error) {
    // Only Safari can show these by itself.
    if (type === 'image/heic') return fromHeic(new Uint8Array(await photo.arrayBuffer()), heic);
    throw error;
  }
}

/** The part of libheif that is used here. */
interface Heif {
  HeifDecoder: new () => { decode(bytes: Uint8Array): HeifPicture[] };
}
interface HeifPicture {
  is_primary(): number;
  get_width(): number;
  get_height(): number;
  display(into: ImageData, done: (drawn: ImageData | null) => void): void;
}

async function fromHeic(bytes: Uint8Array, address: string): Promise<ImageBitmap> {
  isMissing = true;
  const { default: start } = (await import(/* @vite-ignore */ address)) as { default: () => Promise<Heif> };
  const { HeifDecoder } = await start();
  isMissing = false;
  const pictures = new HeifDecoder().decode(bytes);
  const picture = pictures.find((one) => one.is_primary()) ?? pictures[0];
  if (!picture) throw new Error('There is no picture in it');
  const pixels = new ImageData(picture.get_width(), picture.get_height());
  await new Promise<void>((resolve, reject) => picture.display(pixels, (drawn) => (drawn ? resolve() : reject(new Error('Can’t be decoded')))));
  return createImageBitmap(pixels);
}

async function keep(turned: number): Promise<Blob> {
  let upright = turned ? turn(paper, turned) : paper;
  for (;;) {
    let size = 0;
    for (const quality of [0.8, 0.6, 0.45]) {
      // The connector can't make a WebP smaller for Claude, and Safari can't write one.
      const file = await upright.convertToBlob({ type: 'image/jpeg', quality });
      if (file.size <= KEPT_BYTES) return file;
      size = file.size;
    }
    // Only a receipt on gravel gets here, and what is left of its details has to be fewer.
    upright = scaled(upright, Math.max(upright.width, upright.height) * 0.9 * Math.sqrt(KEPT_BYTES / size));
  }
}

function turn(picture: OffscreenCanvas, turned: number): OffscreenCanvas {
  const [canvas, context] = turned % 180 ? canvasFor(picture.height, picture.width) : canvasFor(picture.width, picture.height);
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((turned * Math.PI) / 180);
  context.drawImage(picture, -picture.width / 2, -picture.height / 2);
  return canvas;
}

/** A picture or a part of it, at most this long, on white where it is transparent. */
function scaled(picture: ImageBitmap | OffscreenCanvas, longest: number, { x, y, width, height } = new DOMRectReadOnly(0, 0, picture.width, picture.height)): OffscreenCanvas {
  const scale = Math.min(1, longest / Math.max(width, height));
  const [canvas, context] = canvasFor(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(picture, x, y, width, height, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function canvasOf(pixels: ImageData): OffscreenCanvas {
  const [canvas, context] = canvasFor(pixels.width, pixels.height);
  context.putImageData(pixels, 0, 0);
  return canvas;
}

const pixelsOf = (canvas: OffscreenCanvas): ImageData => canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);

function canvasFor(width: number, height: number): [OffscreenCanvas, OffscreenCanvasRenderingContext2D] {
  const canvas = new OffscreenCanvas(width, height);
  // Its pixels are read more often than it is drawn.
  return [canvas, canvas.getContext('2d', { willReadFrequently: true })!];
}
