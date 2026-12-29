import { formatOn } from '../../core/days.ts';
import { formatDistance, formatMoney, type Units } from '../../core/format.ts';
import type { Job } from '../../core/jobs.ts';
import { happenedOn, type Work } from '../../core/records.ts';
import type { OfCar } from '../actions.ts';
import { pageOfEntry } from '../EntryRow.tsx';
import { Arrow } from '../parts.tsx';
import { link } from '../route.ts';
import { useFew } from './few.tsx';
import { timesOf } from './visits.ts';

export function JobHistory({ job, ...shared }: OfCar & { job: Job }) {
  const { now, units } = shared;
  const times = timesOf(job.id, now.entries, now.care, units);
  const { few, list, more } = useFew(times);
  if (times.length === 0) return null;
  return (
    <section>
      <h2>In your log</h2>
      <ul className="rows" ref={list}>
        {few.map(({ work, apart }) => (
          <li key={work.id}>
            <a className="link-row" href={link(pageOfEntry(work, shared))}>
              <strong>{whenText(work, units)}</strong>
              {[whoText(work), apart].map((text) => text && <span key={text} className="soft">{text}</span>)}
              <Arrow to="right" />
            </a>
          </li>
        ))}
      </ul>
      {more}
    </section>
  );
}

const whenText = (work: Work, units: Units) => `${formatOn(happenedOn(work))}${work.odometer === undefined ? '' : ` at ${formatDistance(work.odometer, units)}`}`;

/** '$212.40 for 3 jobs, at Desert Auto' */
function whoText({ cost, jobs, doneBy, shop }: Work): string {
  const paid = cost && `${formatMoney(cost)}${jobs.length > 1 ? ` for ${jobs.length} jobs` : ''}`;
  const who = shop ? `at ${shop}` : doneBy === 'shop' ? 'at a shop' : doneBy === 'owner' ? 'done by you' : null;
  const text = [paid, who].filter(Boolean).join(', ');
  return text && `${text[0]?.toUpperCase()}${text.slice(1)}`;
}
