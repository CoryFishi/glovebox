// What takes the space in a WebAssembly file: `node tools/measure/wasm-size.mjs file.wasm [how many]`. It has to be built with
// its names, `CARGO_PROFILE_PAGE_STRIP=none`.
import { readFileSync } from 'node:fs';

const [file, most = '40'] = process.argv.slice(2);
const bytes = readFileSync(file);
let at = 8;
const number = () => {
  let value = 0, shift = 0, byte;
  do {
    byte = bytes[at++];
    value += (byte & 127) * 2 ** shift;
    shift += 7;
  } while (byte & 128);
  return value;
};
const text = () => {
  const length = number();
  return bytes.toString('utf8', at, (at += length));
};
const sizes = [], names = new Map(), sections = {};
let imported = 0;
while (at < bytes.length) {
  const id = bytes[at++], length = number(), end = at + length;
  const title = id === 0 ? text() : ['', 'types', 'imports', 'functions', 'tables', 'memory', 'globals', 'exports', 'start', 'elements', 'code', 'data', 'count'][id];
  sections[title] = length;
  if (id === 2) imported = number();
  if (id === 10) for (let left = number(); left--; ) { const size = number(); sizes.push(size); at += size; }
  if (title === 'name') while (at < end) {
    const part = bytes[at++], stop = number() + at;
    if (part === 1) for (let left = number(); left--; ) names.set(number(), text());
    at = stop;
  }
  at = end;
}
console.log(sections);
const groups = new Map();
const all = sizes.map((size, i) => ({ size, name: names.get(i + imported) ?? '?' }));
for (const { size, name } of all) {
  const crate = /(?:^|[<& ])([a-z_0-9]+)(?:\[[0-9a-f]+\])?::/.exec(name)?.[1] ?? 'others';
  groups.set(crate, (groups.get(crate) ?? 0) + size);
}
console.log([...groups].sort((a, b) => b[1] - a[1]).slice(0, 15));
for (const { size, name } of all.sort((a, b) => b.size - a.size).slice(0, +most)) console.log(size, name.slice(0, 150));
