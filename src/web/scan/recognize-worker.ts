import { InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import { TALL } from './recognize-cut.ts';
import { readPage, type Networks } from './recognize-page.ts';

/** Runs the networks. It is a worker, because each picture takes seconds. */

type Addresses = Record<keyof Networks, string>;

let addresses: Addresses;
let networks: Promise<Networks>;

// On a page that is isolated from all others, the engine reads with up to four threads. It starts them from this file too, but they get no pictures.
if (!self.name.startsWith('em-pthread')) addEventListener('message', answer);

// WebView2 gives a worker no worker of its own from the files of the app, but one that begins with an import works.
if (location.hostname === 'tauri.localhost') {
  self.Worker = class extends Worker {
    constructor(address: string | URL, how?: WorkerOptions) {
      const begin = URL.createObjectURL(new Blob([`import ${JSON.stringify(String(address))};`], { type: 'text/javascript' }));
      super(begin, how);
      this.addEventListener('message', () => URL.revokeObjectURL(begin), { once: true });
    }
  };
}

async function answer({ data }: MessageEvent<Addresses | { picture: ImageBitmap; page: number }>): Promise<void> {
  if (!('picture' in data)) {
    addresses = data;
    networks = loaded();
    // Whoever has a picture tries it once more.
    networks.catch(() => {});
    return;
  }
  const { picture, page } = data;
  let failed = 'loading';
  try {
    const ready = await networks.catch(() => (networks = loaded()));
    failed = 'reading';
    const dots = dotsOf(picture);
    // It takes as much memory as its dots.
    picture.close();
    postMessage(await readPage(dots, page, ready));
  } catch (error) {
    postMessage({ failed, why: String(error) });
  }
}

async function loaded(): Promise<Networks> {
  const [glance, find, read, readAgain] = await Promise.all([network(addresses.glance), network(addresses.find), network(addresses.read), network(addresses.readAgain)]);
  return { glance, find, read: (input, width) => read(input, width, TALL), readAgain: (input, width) => readAgain(input, width, TALL) };
}

async function network(address: string): Promise<(input: Float32Array, width: number, height: number) => Promise<Float32Array>> {
  // It reports what it leaves out while it loads, which is of no use here.
  const session = await InferenceSession.create(address, { executionProviders: ['wasm'], logSeverityLevel: 3 });
  const [from, to] = [session.inputNames[0]!, session.outputNames[0]!];
  return async (input, width, height) => {
    const output = await session.run({ [from]: new Tensor('float32', input, [1, 3, height, width]) });
    return output[to]!.data as Float32Array;
  };
}

/** Larger than any photo it gets, except for one that nobody cut to size. */
const LONGEST = 4096;

function dotsOf(picture: ImageBitmap): ImageData {
  const scale = Math.min(1, LONGEST / Math.max(picture.width, picture.height));
  const [width, height] = [Math.round(picture.width * scale), Math.round(picture.height * scale)];
  const canvas = new OffscreenCanvas(width, height);
  const pen = canvas.getContext('2d', { willReadFrequently: true })!;
  // Where a picture is transparent, it means paper.
  pen.fillStyle = 'white';
  pen.fillRect(0, 0, width, height);
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(picture, 0, 0, width, height);
  const dots = pen.getImageData(0, 0, width, height);
  // Otherwise the canvas would keep its own copy of them.
  canvas.width = 0;
  return dots;
}
