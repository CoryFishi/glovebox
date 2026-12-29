import { scroller, topOfWords } from './Bay.tsx';
import { beforeChange, cameBack } from './route.ts';

/** How each page of this visit looked when it was left. The browser can't put that back by itself, because here a column scrolls and not the page. */
const left = new Map<string, { top: number; on: Element | null; /** Among the links to the same page. */ nth: number }>();

beforeChange((from) => {
  const on = document.activeElement;
  left.set(from, { top: scroller()?.scrollTop ?? 0, on, nth: linksLike(on).findIndex((link) => link === on) });
});

const linksLike = (on: Element | null) => (on instanceof HTMLAnchorElement ? [...document.querySelectorAll<HTMLAnchorElement>('.page a')].filter(({ href }) => href === on.href) : []);

const canHaveFocus = (element: Element | null | undefined): element is HTMLElement => element instanceof HTMLElement && element.isConnected && element.checkVisibility();

/** Called once another page stands there. It starts at its top, and one that comes back is as it was. */
export function arrive(): void {
  const spot = cameBack() ? left.get(location.hash) : undefined;
  const area = scroller();
  area?.scrollTo(0, spot?.top ?? Math.min(area.scrollTop, topOfWords()));
  // A field that asked for the focus keeps it.
  if (document.activeElement?.matches('.page :is(input, textarea)') && canHaveFocus(document.activeElement)) return document.activeElement.scrollIntoView({ block: 'nearest' });
  const heading = [...document.querySelectorAll('.page h1[tabindex]')].find(canHaveFocus);
  // A page that was made anew has the same links, but not the same elements.
  const before = spot && [spot.on, linksLike(spot.on)[spot.nth]].find(canHaveFocus);
  (before ?? heading ?? document.querySelector<HTMLElement>('.column'))?.focus({ preventScroll: true });
}
