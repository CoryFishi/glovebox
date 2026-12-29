import type { ReactNode } from 'react';
import { formatOn } from '../core/days.ts';
import { entryText } from '../core/logbook.ts';
import { happenedOn, type Entry } from '../core/records.ts';
import { at, type OfCar } from './actions.ts';
import { Arrow } from './parts.tsx';
import { keyOf, link, type Route } from './route.ts';

type Of = Pick<OfCar, 'now' | 'demo' | 'units'>;

/** Where an entry of the log opens. */
export function pageOfEntry(entry: Entry, shared: Of): Route {
  const key = keyOf(entry);
  if (entry.kind === 'check-up') return at(shared, { tab: 'readings', entry: key });
  return at(shared, entry.kind === 'noticed' ? { open: { is: 'noticed', id: key } } : { page: 'edit', entry: key });
}

/** An entry of the log in the `.rows` of another page. Below it stands its day, or what `children` say about it. */
export function EntryRow({ entry, children, ...shared }: Of & { entry: Entry; children?: ReactNode }) {
  return (
    <a className="link-row" href={link(pageOfEntry(entry, shared))}>
      <strong>{entryText(entry, shared.units, shared.now.care.model)}</strong>
      <span className="soft">{children || formatOn(happenedOn(entry))}</span>
      <Arrow to="right" />
    </a>
  );
}
