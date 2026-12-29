import { useSyncExternalStore } from 'react';

/** Where the visitor is. It lives in the address, so the back button works and leaves a check-up properly. */
export interface Route {
  /** With pretend cars, kept apart from the real ones. */
  demo: boolean;
  /** `car` without one means all of them. */
  page: 'car' | 'check-up' | 'looks' | 'setup' | 'new' | 'edit' | 'add' | 'data' | 'papers';
  car?: string;
  /** What stands on a car's page. The overview if there is none. */
  tab?: Tab | undefined;
  /** What was opened there, in the list or in the car itself. */
  open?: Open;
  /** On the page `new`: what goes into the log. Without it, the page asks. */
  kind?: NewKind;
  /** On the page `new`: what is already known about it. */
  about?: Known;
  /** As `keyOf` has it: which entry on the page `edit`, or which check-up on the tab `readings`. The newest if there is none. */
  entry?: string | undefined;
}

const TABS = ['care', 'parts', 'log', 'readings'] as const;
export type Tab = (typeof TABS)[number];

const OPENS = ['problem', 'noticed', 'symptom', 'job', 'place', 'part', 'paper'] as const;
export const isOpenable = (is: string): is is Open['is'] => isOne(OPENS, is);
export interface Open {
  is: (typeof OPENS)[number];
  /** Of a noticed thing or a paper, what `keyOf` says. */
  id: string;
}

const NEW_KINDS = ['work', 'noticed', 'fuel', 'mileage', 'asked', 'to-do', 'note'] as const;
export type NewKind = (typeof NEW_KINDS)[number];

const LISTS = ['jobs', 'places', 'fixes'] as const;
const WORDS = ['symptom', 'todo', 'text', 'paper', 'part'] as const;
/**
 * Ids that fill in a new entry. `fixes`, `todo` and `paper` are records as `keyOf` has them. `part` is a number: which of
 * several things on that paper.
 */
export type Known = { [list in (typeof LISTS)[number]]?: readonly string[] } & { [word in (typeof WORDS)[number]]?: string };

/** What tells an entry apart from the others of its car. Its whole id has the car in front. */
export const keyOf = ({ id }: { id: string }): string => id.slice(id.indexOf('/') + 1);

export function readRoute(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#?\/?/, '').split('?');
  const parts = path.split('/').filter(Boolean).map(decode);
  const demo = parts[0] === 'demo';
  const [first, car, action, id] = demo ? parts.slice(1) : parts;
  if (first === 'papers' || (!demo && (first === 'add' || first === 'data'))) return { demo, page: first };
  if (first !== 'car' || !car) return { demo, page: 'car' };
  if (action === 'check-up' || action === 'looks' || action === 'setup') return { demo, page: action, car };
  if (action === 'new') return { demo, page: 'new', car, about: readKnown(query), ...(isOne(NEW_KINDS, id) && { kind: id }) };
  if (action === 'edit' && id) return { demo, page: 'edit', car, entry: id };
  if (isOne(TABS, action)) return { demo, page: 'car', car, tab: action, ...(action === 'readings' && id && { entry: id }) };
  // Where the log was in the first version.
  if (action === 'history') return { demo, page: 'car', car, tab: 'log' };
  if (isOne(OPENS, action) && id) return { demo, page: 'car', car, open: { is: action, id } };
  return { demo, page: 'car', car };
}

export function link({ demo, page, car, tab, open, kind, about, entry }: Route): string {
  const parts = demo ? ['demo'] : [];
  if (page === 'add' || page === 'data' || page === 'papers') parts.push(page);
  else if (car) parts.push('car', car, ...(page === 'new' ? ['new', kind] : page === 'edit' ? ['edit', entry] : page !== 'car' ? [page] : open ? [open.is, open.id] : [tab, entry]).filter((part) => part !== undefined));
  const query = about ? writeKnown(about) : '';
  return `#/${parts.map(encodeURIComponent).join('/')}${query && `?${query}`}`;
}

const isOne = <T extends string>(all: readonly T[], one: string | undefined): one is T => (all as readonly (string | undefined)[]).includes(one);

function readKnown(query: string): Known {
  const asked = new URLSearchParams(query);
  const lists = LISTS.flatMap((name) => (asked.has(name) ? [[name, asked.get(name)!.split(',').filter(Boolean)]] : []));
  const words = WORDS.flatMap((name) => (asked.get(name) ? [[name, asked.get(name)!]] : []));
  return Object.fromEntries([...lists, ...words]) as Known;
}

function writeKnown(known: Known): string {
  const filled = [...LISTS, ...WORDS].flatMap((name): [string, string][] => (known[name]?.length ? [[name, String(known[name])]] : []));
  return new URLSearchParams(filled).toString();
}

function decode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

/** The addresses of this visit up to the current one, because the browser doesn't tell them. */
let visited: string[] = [];
let replacing = false;
/** How many steps back the browser is about to go at once. */
let leaving = 0;
/** What takes the place of the forms that are being left. */
let following: Route | null = null;
let isBack = false;
/** Whether the page behind the form begins at its top again. */
let startsOver = false;

export const go = (route: Route): void => void (location.hash = link(route));

/** Without a step to go back to. */
export function goInstead(route: Route): void {
  if (link(route) === location.hash) return;
  replacing = true;
  location.replace(link(route));
}

/** Whether something is being filled in there. */
export const isForm = (hash: string): boolean => ['new', 'edit', 'setup', 'looks'].includes(readRoute(hash).page);

/**
 * Out of a form and back to where its visitor was before, or to `otherwise` if
 * the visit began with the form. That page is as it was left, unless what was
 * saved `turnsIt` into another one.
 */
export function leaveForm(otherwise: Route, turnsIt = false): void {
  const steps = formsOnTop();
  if (steps <= 0 || steps >= visited.length) return goInstead(otherwise);
  leaving = steps;
  startsOver = turnsIt;
  history.go(-steps);
}

/** Out of a form to the page about what came of it. The way back from there skips the form. */
export function finishForm(next: Route): void {
  const steps = formsOnTop() - 1;
  if (steps <= 0) return goInstead(next);
  following = next;
  leaving = steps;
  history.go(-steps);
}

/** One form can lead to another. */
const formsOnTop = (): number => visited.length - 1 - visited.findLastIndex((hash) => !isForm(hash));

/** Where its visitor came from, or `otherwise` if the visit began here. */
export function stepBack(otherwise: Route): void {
  if (visited.length > 1) history.back();
  else goInstead(otherwise);
}

/** Whether the visitor has been here before and came back. */
export const cameBack = (): boolean => isBack;

/** Whether the browser is on its way out of a form. A busy one takes long for that. */
export const isLeaving = (): boolean => leaving > 0;

const watchers = new Set<(from: string) => void>();

/** Calls back on every change of the address, while the page still stands as it was. */
export function beforeChange(watcher: (from: string) => void): () => void {
  watchers.add(watcher);
  return () => void watchers.delete(watcher);
}

function remember(): void {
  const hash = location.hash;
  const back = leaving || Number(visited.at(-2) === hash && !replacing);
  isBack = back > 0 && !startsOver;
  if (back > 0) visited.splice(-back);
  else visited.splice(replacing ? -1 : visited.length, 1, hash);
  leaving = 0;
  replacing = false;
  startsOver = false;
}

function subscribe(listener: () => void) {
  if (visited.length === 0) visited = [location.hash];
  const changed = () => {
    for (const watcher of watchers) watcher(visited.at(-1)!);
    remember();
    const next = following;
    following = null;
    if (next) goInstead(next);
    else listener();
  };
  addEventListener('hashchange', changed);
  return () => removeEventListener('hashchange', changed);
}

export function useRoute(): Route {
  return readRoute(useSyncExternalStore(subscribe, () => location.hash));
}
