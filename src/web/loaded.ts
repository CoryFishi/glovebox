import { useEffect, useState } from 'react';
import type { Part } from '../core/rust.ts';

/** How long to wait before the next try to load something. */
const AGAIN = 5000;

/** Whether a part of the core that isn't there from the beginning can be called. Whoever needs it gets it loaded. */
export function useLoaded(part: Part, isNeeded = true): boolean {
  const [isLoaded, setLoaded] = useState(part.isLoaded());
  useEffect(() => {
    if (isLoaded || !isNeeded) return;
    let isWanted = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = () =>
      part.load().then(
        () => isWanted && setLoaded(true),
        (error: unknown) => {
          console.error(error);
          if (isWanted) timer = setTimeout(load, AGAIN);
        },
      );
    void load();
    return () => {
      isWanted = false;
      clearTimeout(timer);
    };
  }, [part, isLoaded, isNeeded]);
  // Something else can have loaded it as well.
  return isLoaded || part.isLoaded();
}
