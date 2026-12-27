import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** Lists the built files in the service worker, so the page opens without reception. */
const offline: Plugin = {
  name: 'offline',
  apply: 'build',
  enforce: 'post',
  generateBundle(_, bundle) {
    const files = ['icon.svg', ...Object.keys(bundle).filter((file) => file.startsWith('assets/')).sort()];
    const version = createHash('sha256').update(files.join()).digest('hex').slice(0, 12);
    const source = readFileSync(new URL('src/web/sw.js', import.meta.url), 'utf8')
      .replace('__VERSION__', version)
      .replace("['__FILES__']", JSON.stringify(files));
    this.emitFile({ type: 'asset', fileName: 'sw.js', source });
  },
};

/** Keeps the promise that nothing leaves the browser: the page can't connect to anything but its own files. */
const sealed: Plugin = {
  name: 'sealed',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: "default-src 'self'; base-uri 'none'; form-action 'none'" },
      injectTo: 'head-prepend',
    },
  ],
};

export default defineConfig({
  // Relative, so the page works in any folder of any server.
  base: './',
  plugins: [react(), offline, sealed],
  // The page may only load files, so nothing is embedded.
  build: { assetsInlineLimit: 0, license: { fileName: 'licenses.txt' } },
});
