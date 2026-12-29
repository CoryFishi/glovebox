import { useLayoutEffect, useRef, type RefObject } from 'react';

const OUT = 'cubic-bezier(0.2, 0, 0, 1)';

/**
 * Rows that change places glide to the new one, so it can be seen where something went and what took its place. They are
 * found by `data-cause`, also when they move from one list to another. `order` changes whenever they do.
 */
export function useGlide(area: RefObject<HTMLElement | null>, order: string): void {
  const last = useRef<{ order: string; tops: Map<string, number> } | null>(null);
  useLayoutEffect(() => {
    if (!area.current) return;
    const zero = area.current.getBoundingClientRect().top;
    const rows = [...area.current.querySelectorAll<HTMLElement>('[data-cause]')];
    const tops = new Map(rows.map((row) => [row.dataset.cause ?? '', row.getBoundingClientRect().top - zero]));
    const before = last.current;
    last.current = { order, tops };
    if (!before || before.order === order || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const row of rows) {
      const [from, to] = [before.tops.get(row.dataset.cause ?? ''), tops.get(row.dataset.cause ?? '')];
      if (from !== undefined && to !== undefined && from !== to) row.animate([{ translate: `0 ${from - to}px` }, { translate: '0 0' }], { duration: 280, easing: OUT });
    }
  });
}
