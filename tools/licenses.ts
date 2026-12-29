import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

interface Crate {
  id: string;
  name: string;
  version: string;
  license: string | null;
  license_file: string | null;
  authors: string[];
  repository: string | null;
  manifest_path: string;
  source: string | null;
}
interface Metadata {
  packages: Crate[];
  resolve: { nodes: { id: string; deps: { pkg: string; dep_kinds: { kind: string | null }[] }[] }[] };
}

/** The licenses of everything that Cargo builds into one of our own programs, each text once. */
export function licensesOf(program: string, target: string, features: string[] = []): string {
  const args = ['metadata', '--format-version=1', '--locked', '--filter-platform', target, ...features];
  const { packages, resolve } = JSON.parse(execFileSync('cargo', args, { cwd: join(import.meta.dirname, '..'), encoding: 'utf8', maxBuffer: 2 ** 28 })) as Metadata;
  const crates = new Map(packages.map((crate) => [crate.id, crate]));
  const needs = new Map(resolve.nodes.map(({ id, deps }) => [id, deps.filter((dep) => dep.dep_kinds.some(({ kind }) => kind === null)).map(({ pkg }) => pkg)]));
  const first = packages.find(({ name, source }) => name === program && source === null);
  if (!first) throw new Error(`Cargo knows no program ${program}`);
  const all = new Set([first.id]);
  // A set also goes through what is added on the way.
  for (const id of all) for (const need of needs.get(id) ?? []) all.add(need);

  const texts = new Map<string, string[]>();
  const named = [...all].map((id) => crates.get(id)!).filter(({ source }) => source !== null).sort((a, b) => (a.name < b.name ? -1 : 1));
  for (const crate of named) {
    // A crate without the text usually has a sibling that brings it.
    const isSibling = (other: Crate) => other.license === crate.license && other.authors.length > 0 && other.authors.join() === crate.authors.join();
    const text = textOf(crate) ?? named.filter(isSibling).map(textOf).find(Boolean) ?? onlyNamed(crate);
    texts.set(text, [...(texts.get(text) ?? []), `${crate.name} ${crate.version} (${crate.license ?? 'its own license'})`]);
  }
  return [...texts].map(([text, names]) => `\n## ${names.join(', ')}\n\n${text}\n`).join('');
}

/** Of several licenses to choose from, the shortest. */
function textOf({ manifest_path, license_file }: Crate): string | undefined {
  const folder = dirname(manifest_path);
  const files = license_file ? [license_file] : readdirSync(folder).filter((name) => /^(licen[sc]e|copying|unlicense)/i.test(name) && !/\.(rs|toml|spdx)$/i.test(name));
  const texts = files.map((name) => join(folder, name)).filter((path) => existsSync(path)).flatMap((path) => {
    try {
      return readFileSync(path, 'utf8').replaceAll('\r\n', '\n').trim();
    } catch {
      return [];
    }
  });
  return texts.filter(Boolean).sort((a, b) => a.length - b.length)[0];
}

const MIT = `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

function onlyNamed({ name, license, authors, repository }: Crate): string {
  const lines = [`Copyright (c) ${authors.join(', ') || `the authors of ${name}`}`, repository && `Source: ${repository}`, license?.includes('MPL-2.0') && 'License: https://www.mozilla.org/MPL/2.0/'];
  return [lines.filter(Boolean).join('\n'), ...(license?.includes('MIT') ? [MIT] : [])].join('\n\n');
}

if (import.meta.main) process.stdout.write(licensesOf(process.argv[2]!, process.argv[3]!));
