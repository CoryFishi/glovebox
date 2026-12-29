import { part } from './rust.ts';

/** What packs and unpacks files. They can be so large that everything it took for them is given back after each call, so every call needs `load` first. */
export const files = part(new URL('./wasm/files.wasm', import.meta.url), { once: true });
