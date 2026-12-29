import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { build, type InlineConfig } from 'vite';
import about from '../package.json' with { type: 'json' };

const root = join(import.meta.dirname, '..');

/**
 * Puts the app together: a folder Electron can start as it is, and next to it
 * the connector for Claude. Gives back that folder.
 */
export async function buildApp(out: string): Promise<string> {
  const folder = join(out, 'app');
  await Promise.all([
    build({ root, logLevel: 'error', build: { outDir: join(folder, 'page'), emptyOutDir: true } }),
    build({ root, logLevel: 'error', configFile: join(root, 'mcp.config.ts'), build: { outDir: out } }),
    build(part('main.ts', folder, { format: 'es', entryFileNames: 'main.js' })),
    // The window's sandbox takes the bridge only as one file in the older format.
    build(part('preload.ts', folder, { format: 'cjs', entryFileNames: 'preload.cjs' })),
  ]);
  const { version, description, license } = about;
  const app = { name: 'glovebox', productName: 'Glovebox', version, description, author: 'Glovebox contributors', license, type: 'module', main: 'main.js' };
  await writeFile(join(folder, 'package.json'), `${JSON.stringify(app, null, 2)}\n`);
  return folder;
}

function part(file: string, outDir: string, output: { format: 'es' | 'cjs'; entryFileNames: string }): InlineConfig {
  return {
    root,
    configFile: false,
    publicDir: false,
    logLevel: 'error',
    build: { ssr: join('desktop', file), target: 'node24', outDir, emptyOutDir: false, rolldownOptions: { external: ['electron'], output } },
    ssr: { noExternal: true },
  };
}

if (import.meta.main) await buildApp(join(root, 'release'));
