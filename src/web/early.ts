import { more } from '../core/more.ts';

// The pretend cars need this part too. Whoever comes to see them shouldn't wait for one part after the other.
if (location.hash.startsWith('#/demo')) more.load().catch(() => {});
