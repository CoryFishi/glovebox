import { part } from './rust.ts';

/** What the page needs from the beginning. */
export const core = part(new URL('./wasm/core.wasm', import.meta.url));
await core.load();
