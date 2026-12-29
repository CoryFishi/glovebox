import { useEffect, useState } from 'react';
import type { Part } from '../core/rust.ts';

/** Whether a part of the core that isn't there from the beginning can be called. Whoever asks gets it loaded. */
export function useLoaded(part: Part): boolean {
  const [isLoaded, setLoaded] = useState(part.isLoaded());
  useEffect(() => {
    let isWanted = true;
    // Without it the page stays as it is, and the next one who asks tries again.
    if (!isLoaded) part.load().then(() => isWanted && setLoaded(true), console.error);
    return () => void (isWanted = false);
  }, [part, isLoaded]);
  return isLoaded;
}
