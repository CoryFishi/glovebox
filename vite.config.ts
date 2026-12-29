import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { buildParts } from './tools/core/build.ts';
import { licensesOf } from './tools/licenses.ts';

const here = (path: string) => new URL(path, import.meta.url);
const textIn = (file: string) => readFileSync(here(file), 'utf8').trim();
const filesIn = (folder: string) => readdirSync(here(folder)).sort().map((name) => ({ name, content: readFileSync(here(`${folder}/${name}`)) }));

/** Builds the core out of Rust before the page. */
const core: Plugin = { name: 'core', buildStart: buildParts };

/** Tells one version of these files from the next. */
function versionOf(files: { name: string; content?: Uint8Array }[]): string {
  const hash = createHash('sha256');
  for (const { name, content = '' } of files) hash.update(name).update(content);
  return hash.digest('hex').slice(0, 12);
}

/**
 * What reads papers is large, and many people never bring one. So all of it lies in the folder `scan/`, and none of it
 * loads before somebody does.
 */
const readsPapers = (file: string) => /(^|\/)(src\/web\/scan|node_modules\/(pdfjs-dist|onnxruntime-web))\//.test(file);

const PDF_JS = 'node_modules/pdfjs-dist';
/** pdf.js fetches what is in here by its name, so it keeps it. */
const PDF_FOLDERS = ['cmaps', 'iccs', 'standard_fonts', 'wasm'];

/** Puts what pdf.js needs besides its code into `scan/pdf/`. */
const pdfFiles: Plugin = {
  name: 'pdf-files',
  configureServer: ({ middlewares }) =>
    void middlewares.use((request, _, next) => {
      request.url = request.url?.replace(/^\/scan\/pdf\//, `/${PDF_JS}/`);
      next();
    }),
  generateBundle() {
    for (const folder of PDF_FOLDERS) {
      for (const { name, content } of filesIn(`${PDF_JS}/${folder}`)) this.emitFile({ type: 'asset', fileName: `scan/pdf/${folder}/${name}`, source: content });
    }
  },
};

const LIBHEIF = 'node_modules/libheif-js/libheif-wasm';
const HEIC_FILES: [name: string, from: string][] = [['libheif.js', 'libheif-bundle.mjs'], ['LICENSE.txt', 'LICENSE']];

/** Opens photos from an iPhone. Its license wants it to stay a file of its own, so that anybody can exchange it. */
const heicFiles: Plugin = {
  name: 'heic-files',
  configureServer: ({ middlewares }) =>
    void middlewares.use((request, _, next) => {
      if (request.url?.startsWith('/scan/heic/libheif.js')) request.url = `/${LIBHEIF}/libheif-bundle.mjs`;
      next();
    }),
  generateBundle() {
    for (const [name, from] of HEIC_FILES) this.emitFile({ type: 'asset', fileName: `scan/heic/${name}`, source: readFileSync(here(`${LIBHEIF}/${from}`)) });
  },
};

/** Lists the built files in the service worker, so the page opens without reception. */
const offline: Plugin = {
  name: 'offline',
  apply: 'build',
  enforce: 'post',
  generateBundle(_, bundle) {
    const built = Object.keys(bundle).sort();
    // The page can't start without what its own files import, even if that lies with what reads papers.
    const own = new Set(built.filter((file) => file.startsWith('assets/')));
    for (const file of own) {
      const chunk = bundle[file];
      if (chunk?.type === 'chunk') for (const other of chunk.imports) own.add(other);
    }
    const files = ['icon.svg', ...own];
    const named = [...built.filter((file) => !own.has(file) && /^scan\/(?!pdf\/|heic\/)/.test(file)), ...filesIn('public/scan/ocr').map(({ name }) => `scan/ocr/${name}`)];
    const unnamed = filesIn('public/scan/pretend');
    // The first folder that fits counts.
    const kept = {
      'cars/': `cars-${versionOf(filesIn('public/cars'))}`,
      'scan/pdf/': `pdf-${versionOf(PDF_FOLDERS.flatMap((folder) => filesIn(`${PDF_JS}/${folder}`)))}`,
      'scan/heic/': `heic-${versionOf(HEIC_FILES.map(([name, from]) => ({ name, content: readFileSync(here(`${LIBHEIF}/${from}`)) })))}`,
      'scan/': `scan-${versionOf([...named.map((name) => ({ name })), ...unnamed])}`,
    };
    const source = textIn('src/web/sw.js')
      .replace('__VERSION__', versionOf([{ name: files.join() }]))
      .replace("['__FILES__']", JSON.stringify(files))
      .replace("{ '__KEPT__': '' }", JSON.stringify(kept))
      .replace("['__NAMED__']", JSON.stringify(named));
    this.emitFile({ type: 'asset', fileName: 'sw.js', source });
  },
};

/** What comes along besides code: what it is, its license, and the file with its text. */
const CREDITS: [what: string, license: string, file: string][] = [
  ['Barlow and Barlow Condensed, the typeface', 'OFL-1.1', 'node_modules/@fontsource/barlow/LICENSE'],
  ['Caruspex, the shapes of the 3D cars, https://github.com/SenseiIssei/Caruspex', 'MIT', 'tools/cars/LICENSE-Caruspex.txt'],
  ['Adobe’s CMap files, for the letters of other languages in PDF files', 'BSD-3-Clause', `${PDF_JS}/cmaps/LICENSE`],
  ['The color profile CGATS001Compat, for PDF files', 'CC0-1.0', `${PDF_JS}/iccs/LICENSE`],
  ['The Foxit fonts, for PDF files that only name theirs', 'BSD-3-Clause', `${PDF_JS}/standard_fonts/LICENSE_FOXIT`],
  ['Liberation Sans, for PDF files that only name their font', 'GPL-2.0 with exceptions', `${PDF_JS}/standard_fonts/LICENSE_LIBERATION`],
  ['PDFium’s JBIG2 decoder, for pictures in PDF files', 'BSD-3-Clause and Apache-2.0', `${PDF_JS}/wasm/LICENSE_JBIG2`],
  ['The way pdf.js brings this decoder', 'Apache-2.0', `${PDF_JS}/wasm/LICENSE_PDFJS_JBIG2`],
  ['OpenJPEG, for pictures in PDF files', 'BSD-2-Clause', `${PDF_JS}/wasm/LICENSE_OPENJPEG`],
  ['The way pdf.js brings OpenJPEG', 'BSD-2-Clause', `${PDF_JS}/wasm/LICENSE_PDFJS_OPENJPEG`],
  ['qcms, for the colors in PDF files', 'MIT', `${PDF_JS}/wasm/LICENSE_QCMS`],
  ['The way pdf.js brings qcms', 'MIT', `${PDF_JS}/wasm/LICENSE_PDFJS_QCMS`],
  ['libheif and libde265, for photos from an iPhone. They are the file scan/heic/libheif.js, which anybody can exchange. Source: https://github.com/catdad-experiments/libheif-js', 'LGPL-3.0', `${LIBHEIF}/LICENSE`],
  ['QuickJS, a part of pdf.js', 'MIT', `${PDF_JS}/wasm/LICENSE_QUICKJS`],
  ['The way pdf.js brings QuickJS', 'MIT', `${PDF_JS}/wasm/LICENSE_PDFJS_QUICKJS`],
];

/** Vite lists the licenses of the code that comes along. It misses other files, and the code that runs in workers. */
const credits = (isApp: boolean): Plugin => ({
  name: 'credits',
  apply: 'build',
  generateBundle: {
    order: 'post',
    handler(_, bundle) {
      const list = bundle['licenses.txt'];
      if (list?.type !== 'asset') return this.error('Vite made no licenses.txt to add to');
      list.source += [...CREDITS.map(([what, license, file]) => `\n## ${what} (${license})\n\n${textIn(file)}\n`), `\n${textIn('tools/reading/LICENSES.txt')}\n`, licensesOf('glovebox-page', 'wasm32-unknown-unknown'), isApp ? licensesOf('glovebox', 'x86_64-pc-windows-msvc') : ''].join('');
    },
  },
});

/** Keeps the promise that nothing leaves the browser: the page can't connect to anything but its own files. */
const POLICY = [
  "default-src 'self'",
  // Reading papers takes WebAssembly. Text still never becomes code.
  "script-src 'self' 'wasm-unsafe-eval'",
  "img-src 'self' blob: data:",
  "worker-src 'self' blob:",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const sealed: Plugin = {
  name: 'sealed',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY }, injectTo: 'head-prepend' }],
};

const inFolder = (reads: boolean, end: string) => `${reads ? 'scan' : 'assets'}/[name]-[hash]${end}`;

/** Nothing shows without the core, so it comes together with the code and not after it. */
const early: Plugin = {
  name: 'early',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: (_, { bundle = {} }) =>
      Object.keys(bundle).filter((file) => /^assets\/core-.*\.wasm$/.test(file)).map((file) => ({ tag: 'link', attrs: { rel: 'preload', as: 'fetch', type: 'application/wasm', crossorigin: true, href: `./${file}` }, injectTo: 'head' as const })),
  },
};

export default defineConfig(({ mode }) => ({
  // Relative, so the page works in any folder of any server.
  base: './',
  // The desktop app has its files at hand, and says itself what the page may do.
  plugins: [core, early, react(), pdfFiles, heicFiles, credits(mode === 'app'), ...(mode === 'app' ? [] : [offline, sealed])],
  // They find their own files next to them, and packed into one they would not.
  optimizeDeps: { exclude: ['onnxruntime-web', 'pdfjs-dist'] },
  build: {
    // The page may only load files, so nothing is embedded.
    assetsInlineLimit: 0,
    license: { fileName: 'licenses.txt' },
    rolldownOptions: {
      output: {
        chunkFileNames: ({ facadeModuleId, moduleIds }) => inFolder(facadeModuleId ? readsPapers(facadeModuleId) : moduleIds.length > 0 && moduleIds.every(readsPapers), '.js'),
        assetFileNames: ({ originalFileNames }) => inFolder(originalFileNames.some(readsPapers), '[extname]'),
      },
    },
  },
  // Only papers are read in workers.
  worker: {
    format: 'es',
    rolldownOptions: {
      output: {
        entryFileNames: inFolder(true, '.js'),
        chunkFileNames: inFolder(true, '.js'),
        assetFileNames: ({ names }) => (names.some((name) => name.startsWith('ort-')) ? 'scan/ort/[name]-[hash][extname]' : inFolder(true, '[extname]')),
      },
    },
  },
}));
