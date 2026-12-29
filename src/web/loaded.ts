import { useEffect, useState } from 'react';
import type { Part } from '../core/rust.ts';

/** How long to wait before the next try to load something. */
const AGAIN = 5000;

/** Whether a part of the core that isn't there from the beginning can be called. Whoever needs it gets it loaded. `onMissing` hears once that it couldn't be, and has to stay the same function. */
export function useLoaded(part: Part, isNeeded = true, onMissing?: () => void): boolean {
  const [isLoaded, setLoaded] = useState(part.isLoaded());
  useEffect(() => {
    if (isLoaded || !isNeeded) return;
    let isWanted = true;
    let isTold = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = () =>
      part.load().then(
        () => isWanted && setLoaded(true),
        (error: unknown) => {
          console.error(error);
          if (!isWanted) return;
          timer = setTimeout(load, AGAIN);
          if (!isTold) onMissing?.();
          isTold = true;
        },
      );
    void load();
    return () => {
      isWanted = false;
      clearTimeout(timer);
    };
  }, [part, isLoaded, isNeeded, onMissing]);
  // Something else can have loaded it as well.
  return isLoaded || part.isLoaded();
}
