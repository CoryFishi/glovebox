import { useRef, useState, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';

/** As many rows as somebody can take in at once. */
const FEW = 5;

/** The first of a long list, and a button for the rest. */
export function useFew<T>(all: T[]) {
  const [isAll, setAll] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  // A button for a single row would take as much room as the row.
  const isLong = !isAll && all.length > FEW + 1;
  function show(event: MouseEvent) {
    flushSync(() => setAll(true));
    // The button is gone. Whoever pressed it with the keyboard goes on in what it brought up.
    if (event.detail === 0) list.current?.children[FEW]?.querySelector<HTMLElement>('a, button')?.focus();
  }
  const more = isLong && (
    <button type="button" className="quiet more-rows care-rest" onClick={show}>
      Show {all.length - FEW} more
    </button>
  );
  return { few: isLong ? all.slice(0, FEW) : all, list, more };
}
