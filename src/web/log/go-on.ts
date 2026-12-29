import { flushSync } from 'react-dom';
import { mayFocus } from '../fields.tsx';

/** Takes an answer that was pressed. It is gone after that, so the keyboard goes on in the field it filled. */
export function takeInto(field: Element | null | undefined, take: () => void): void {
  flushSync(take);
  const next = [...(field?.querySelectorAll<HTMLElement>('input, select, button') ?? [])].at(-1);
  if (next && (mayFocus() || !next.matches('input'))) next.focus({ preventScroll: true });
}
