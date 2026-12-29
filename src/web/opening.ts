import { useSyncExternalStore } from 'react';

/** The reading somebody chose over the picture. The list opens it once it stands there. */
let wanted: string | null = null;
const listeners = new Set<() => void>();

export function openReading(id: string | null): void {
  wanted = id;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useWantedReading = (): string | null => useSyncExternalStore(subscribe, () => wanted);
