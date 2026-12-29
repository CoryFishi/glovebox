/**
 * Writes down what every exported function of src/core answers while the tests run, one file for each module:
 *
 *   ORACLE_OUT=<folder> node --import ./tools/oracle/record.mjs --test test/visit*.test.ts
 *
 * With `export * from` for everything and a wrapper over each function, other modules get the recorded one.
 */
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseSync } from 'rolldown/experimental';
import { isWhole, packed } from './value.mjs';

const CORE = fileURLToPath(new URL('../../src/core/', import.meta.url));
const OUT = process.env.ORACLE_OUT;
const MOST = Number(process.env.ORACLE_MOST ?? 150);
const LARGEST = 400_000;

const isCore = (url) => url.startsWith('file:') && url.endsWith('.ts') && fileURLToPath(url).startsWith(CORE);

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.endsWith('?real')) return { url: new URL(specifier, context.parentURL).href, format: 'module', shortCircuit: true };
    // Inside the real module, './x.ts' means the recorded one next to it.
    return next(specifier, context.parentURL?.endsWith('?real') ? { ...context, parentURL: context.parentURL.slice(0, -5) } : context);
  },
  load(url, context, next) {
    if (url.endsWith('?real')) return { format: 'module', source: stripTypeScriptTypes(readFileSync(fileURLToPath(url.slice(0, -5)), 'utf8')), shortCircuit: true };
    if (!isCore(url)) return next(url, context);
    const path = fileURLToPath(url);
    const text = readFileSync(path, 'utf8');
    const { program } = parseSync(path, text);
    const names = program.body.flatMap(({ type, declaration }) => {
      if (type !== 'ExportNamedDeclaration' || !declaration) return [];
      if (declaration.type === 'FunctionDeclaration') return declaration.async || declaration.generator ? [] : [declaration.id.name];
      if (declaration.type !== 'VariableDeclaration') return [];
      return declaration.declarations.filter(({ init }) => init?.type === 'ArrowFunctionExpression' && !init.async).map(({ id }) => id.name);
    });
    const module = relative(CORE, path).replaceAll('\\', '/').replace(/\.ts$/, '');
    const source = [
      `import * as real from ${JSON.stringify(`${pathToFileURL(path).href}?real`)};`,
      `export * from ${JSON.stringify(`${pathToFileURL(path).href}?real`)};`,
      ...names.map((name) => `export function ${name}(...given) { return globalThis.__oracle(${JSON.stringify(module)}, ${JSON.stringify(name)}, real.${name}, given); }`),
    ].join('\n');
    return { format: 'module', source, shortCircuit: true };
  },
});

const kept = new Map();
const lines = new Map();

globalThis.__oracle = (module, name, real, given) => {
  const key = `${module}.${name}`;
  let about = kept.get(key);
  if (!about) kept.set(key, (about = { calls: 0, seen: new Set() }));
  about.calls += 1;
  // The first ones, and then fewer and fewer, so that later tests are in it too.
  if (about.seen.size >= MOST || (about.calls > 40 && about.calls % Math.ceil(about.calls / 40) !== 0)) return real(...given);
  let args;
  try {
    // What `changed` gets as undefined takes a field away.
    args = JSON.stringify(given.map((one, at) => (name === 'changed' && at === 1 ? { ...packed(one), ...Object.fromEntries(Object.entries(one).filter(([, value]) => value === undefined).map(([field]) => [field, { $undef: true }])) } : packed(one))));
  } catch {
    return real(...given);
  }
  // Some tests have a clock of their own.
  const now = Date.now();
  let answer, thrown;
  try {
    answer = real(...given);
  } catch (error) {
    thrown = error;
  }
  if (args.length < LARGEST && isWhole(args) && !about.seen.has(args)) {
    about.seen.add(args);
    let result = 'null';
    try {
      result = JSON.stringify(thrown ? { $throws: String(thrown.message) } : packed(answer));
    } catch {
      result = '{"$fn":true}';
    }
    if (isWhole(result) && result.length < LARGEST) {
      const line = `{"f":${JSON.stringify(name)},"now":${now},"a":${args},"r":${result}}\n`;
      if (!lines.has(module)) lines.set(module, []);
      lines.get(module).push(line);
    }
  }
  if (thrown) throw thrown;
  return answer;
};

process.on('exit', () => {
  for (const [module, all] of lines) {
    const path = join(OUT, `${module}.${process.pid}.jsonl`);
    mkdirSync(dirname(path), { recursive: true });
    appendFileSync(path, all.join(''));
  }
});
