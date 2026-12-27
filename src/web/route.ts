import { useSyncExternalStore } from 'react';

/** Where the visitor is. It lives in the address, so the back button works and leaves a check-up properly. */
export interface Route {
  /** With pretend cars, kept apart from the real ones. */
  demo: boolean;
  page: 'car' | 'check-up' | 'add' | 'data';
  car?: string;
}

export function readRoute(hash: string): Route {
  const parts = hash.replace(/^#?\/?/, '').split('/').filter(Boolean);
  const demo = parts[0] === 'demo';
  const [first, car, action] = demo ? parts.slice(1) : parts;
  if (!demo && (first === 'add' || first === 'data')) return { demo, page: first };
  if (first === 'car' && car) return { demo, page: action === 'check-up' ? 'check-up' : 'car', car };
  return { demo, page: 'car' };
}

export function link({ demo, page, car }: Route): string {
  const parts = [demo && 'demo', page === 'add' || page === 'data' ? page : car && `car/${car}`, page === 'check-up' && page];
  return `#/${parts.filter(Boolean).join('/')}`;
}

export const go = (route: Route): void => void (location.hash = link(route));

function subscribe(listener: () => void) {
  addEventListener('hashchange', listener);
  return () => removeEventListener('hashchange', listener);
}

export function useRoute(): Route {
  return readRoute(useSyncExternalStore(subscribe, () => location.hash));
}
