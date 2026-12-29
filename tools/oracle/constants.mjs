/** Writes down everything src/core exports that isn't a function: node tools/oracle/constants.mjs <folder> */
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { packed } from './value.mjs';

for (const file of readdirSync('src/core', { recursive: true }).filter((name) => name.endsWith('.ts'))) {
  const module = file.replaceAll('\\', '/').replace(/\.ts$/, '');
  const all = Object.entries(await import(`../../src/core/${module}.ts`)).filter(([, value]) => typeof value !== 'function' && !(typeof value === 'object' && value !== null && '_zod' in value));
  if (all.length === 0) continue;
  const path = join(process.argv[2], `${module}.constants.json`);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(Object.fromEntries(all.map(([name, value]) => [name, packed(value)]))));
}
