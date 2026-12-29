/**
 * Builds the Rust core for the page: `node tools/core/build.ts`. Each part gets only the functions the page calls, see
 * `is_asked` in `crates/core/src/bridge.rs`. With `all` it builds the one that tests in Node use, which has every function.
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const ROOT = new URL('../../', import.meta.url);
const OUT = new URL('src/core/wasm/', ROOT);
const PARTS = ['core', 'more', 'papers', 'files'] as const;

const sourcesIn = (folder: string) =>
  readdirSync(new URL(folder, ROOT), { recursive: true, encoding: 'utf8' })
    .map((name) => name.replaceAll('\\', '/'))
    .filter((name) => /\.tsx?$/.test(name))
    .map((name) => ({ name, text: readFileSync(new URL(`${folder}/${name}`, ROOT), 'utf8') }));

/** The functions of each part that something in `src` uses, as `is_asked` wants them. */
export function askedOf(): Record<(typeof PARTS)[number], string> {
  const ours = sourcesIn('src/core');
  const used = new Map<string, Set<string>>();
  const note = (file: string, names: string) => {
    const all = used.get(file) ?? new Set();
    used.set(file, all);
    for (const name of names.split(',')) all.add(name.trim().split(' as ')[0]!);
  };
  for (const { text } of sourcesIn('src/web')) for (const [, names = '', file = ''] of text.matchAll(/import\s+(?!type)\{([^}]*)\}\s+from\s+'[^']*core\/([^']*)'/g)) note(file, names);
  for (const { name, text } of ours) {
    for (const [, names = '', file = ''] of text.matchAll(/import\s+(?!type)\{([^}]*)\}\s+from\s+'([^']*)'/g)) note(new URL(file, `file:///${name}`).pathname.slice(1), names);
  }
  const asked = { core: '', more: '', papers: '', files: '' };
  for (const { name, text } of ours) {
    for (const found of text.matchAll(/\b(core|more|papers|files)\.(of|later|constant)(?:<.*?>)?\('([^']+)', '([^']+)'\)/g)) {
      const [, part, how, module, its] = found as unknown as [string, keyof typeof asked, string, string, string];
      const [, isExport, called = ''] = [...text.slice(0, found.index).matchAll(/^(export )?const (\w+)/gm)].at(-1) ?? [];
      // One that isn't exported belongs to something that is. A constant is read when its file loads, whoever imports it.
      if (how !== 'constant' && isExport && !used.get(name)?.has(called)) continue;
      const inRust = module.replace('finder/where', 'finder/offers').replace('models/index', 'models').replaceAll('/', '::').replaceAll('-', '_');
      asked[part] += `${inRust}::${its},`;
    }
  }
  return asked;
}

async function build(name: string, profile: string, asked?: string): Promise<void> {
  const folder = `target/page/${name}`;
  const env = { ...process.env, ...(asked !== undefined && { GLOVEBOX_ASKED: asked }) };
  const given = ['build', '--quiet', '--profile', profile, '--package', 'glovebox-page', '--target', 'wasm32-unknown-unknown', '--target-dir', folder];
  await promisify(execFile)('cargo', given, { cwd: ROOT, env, maxBuffer: 1 << 26 });
  mkdirSync(OUT, { recursive: true });
  const built = readFileSync(new URL(`${folder}/wasm32-unknown-unknown/${profile}/glovebox_page.wasm`, ROOT));
  const file = new URL(`${name}.wasm`, OUT);
  // Somebody else may be reading it.
  if (!existsSync(file) || !built.equals(readFileSync(file))) writeFileSync(file, built);
}

export async function buildParts(): Promise<void> {
  const asked = askedOf();
  // The first `cargo` fetches what `rust-toolchain.toml` asks for. Several at once get in each other's way.
  await promisify(execFile)('cargo', ['--version'], { cwd: ROOT });
  await Promise.all(PARTS.map((part) => build(part, 'page', asked[part])));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await (process.argv[2] === 'all' ? build('all', 'node-tests') : buildParts());
