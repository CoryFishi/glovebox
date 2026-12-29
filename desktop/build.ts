import { execFileSync, spawnSync } from 'node:child_process';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { build } from 'vite';
import about from '../package.json' with { type: 'json' };
import { licensesOf } from '../tools/licenses.ts';

/**
 * Puts the app together with the connector for Claude next to it, and starts it. With `installer` as its argument it
 * makes one file instead that installs Glovebox for whoever opens it, without administrator rights.
 */

const root = join(import.meta.dirname, '..');
const release = join(root, 'release');
const built = join(root, 'target', 'release');
const cargo = (...args: string[]) => execFileSync('cargo', args, { cwd: root, stdio: 'inherit' });
const forInstaller = process.argv.includes('installer');

await mkdir(release, { recursive: true });
await build({ root, mode: 'app', logLevel: 'error', build: { outDir: join(release, 'page'), emptyOutDir: true } });
await writeFile(join(release, 'glovebox-mcp-licenses.txt'), licensesOf('glovebox-connector', 'x86_64-pc-windows-msvc'));
cargo('build', '--release', '-p', 'glovebox-connector');

if (forInstaller) {
  const config = {
    version: about.version,
    bundle: { resources: { [join(built, 'glovebox-mcp.exe')]: 'glovebox-mcp.exe', [join(release, 'glovebox-mcp-licenses.txt')]: 'glovebox-mcp-licenses.txt' } },
  };
  await writeFile(join(release, 'installer.json'), JSON.stringify(config));
  const cli = join(root, 'node_modules', '@tauri-apps', 'cli', 'tauri.js');
  execFileSync(process.execPath, [cli, 'build', '--config', join(release, 'installer.json')], { cwd: join(root, 'crates', 'app'), stdio: 'inherit' });
  await copyFile(join(built, 'bundle', 'nsis', `Glovebox_${about.version}_x64-setup.exe`), join(release, `Glovebox-Setup-${about.version}.exe`));
} else {
  cargo('build', '--release', '-p', 'glovebox', '--features', 'tauri/custom-protocol');
  process.exitCode = spawnSync(join(built, 'glovebox.exe'), { stdio: 'inherit' }).status ?? 1;
}
