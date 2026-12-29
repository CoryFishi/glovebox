import { part } from './rust.ts';

/** What the page needs only now and then: check-ups, the example, the text for a chat, the code for a phone. */
export const more = part(new URL('./wasm/more.wasm', import.meta.url));
