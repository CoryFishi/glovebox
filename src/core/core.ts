import { missing } from './missing.ts';
import { more } from './more.ts';
import { part } from './rust.ts';

/** What the page needs from the beginning. */
export const core = part(new URL('./wasm/core.wasm', import.meta.url));

// The pretend cars need this part too. Whoever comes to see them shouldn't wait for one part after the other.
if (globalThis.location?.hash.startsWith('#/demo')) more.load().catch(() => {});

// Nothing of the page can run without the core.
while (!core.isLoaded()) {
  await core.load().catch((error: unknown) => {
    console.error(error);
    return missing();
  });
}
