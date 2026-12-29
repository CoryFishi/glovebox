import { flushSync } from 'react-dom';

/** Changes something without moving what was pressed, so that it stays under the finger when a row above it closes. */
export function inPlace(pressed: HTMLElement, change: () => void): void {
  const { top } = pressed.getBoundingClientRect();
  flushSync(change);
  // On a phone the whole page scrolls, and beside the picture only the column does.
  for (const scroller of [pressed.closest('.column'), window]) {
    scroller?.scrollBy({ top: pressed.getBoundingClientRect().top - top, behavior: 'instant' });
  }
}
