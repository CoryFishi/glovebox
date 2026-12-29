import { part } from './rust.ts';

/** What understands papers. It is large, so it only comes once there is one: whoever has papers waits for `load` first. */
export const papers = part(new URL('./wasm/papers.wasm', import.meta.url));
