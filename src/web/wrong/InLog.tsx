import { workFor } from '../../core/clues.ts';
import { formatOn } from '../../core/days.ts';
import { nameOf, titleOf } from '../../core/logbook.ts';
import { changed, happenedOn, type NoticedEntry, type Work } from '../../core/records.ts';
import { at, keep, type OfCar } from '../actions.ts';
import { EntryRow } from '../EntryRow.tsx';
import { Arrow } from '../parts.tsx';
import { keyOf, link } from '../route.ts';
import { overText } from './words.ts';

/** Each list with the sentence that says why it stands there. */
type List = [told: string, entries: readonly (Work | NoticedEntry)[]];

/** Older ones say little about it, and all of them are in the log. */
const MOST = 5;

/** Work and other times that say something about it. */
export function InLog({ lists, ...shared }: OfCar & { lists: List[] }) {
  const filled = lists.filter(([, entries]) => entries.length > 0);
  if (filled.length === 0) return null;
  return (
    <section>
      <h2>In your log</h2>
      {filled.map(([told, entries]) => (
        <div key={told} className="wrong-list">
          <p>{told}</p>
          <ul className="rows">
            {entries.slice(0, MOST).map((entry) => (
              <li key={entry.id}>{entry.kind === 'work' ? <EntryRow {...shared} entry={entry} /> : <TimeRow {...shared} entry={entry} />}</li>
            ))}
          </ul>
          {entries.length > MOST && (
            <p className="soft">
              And {entries.length - MOST} more in{' '}
              <a className="quiet" href={link(at(shared, { tab: 'log' }))}>
                the log
              </a>
              .
            </p>
          )}
        </div>
      ))}
    </section>
  );
}

/** The same thing at another time, so its days tell more than its name. */
function TimeRow({ entry, ...shared }: Pick<OfCar, 'now' | 'demo'> & { entry: NoticedEntry }) {
  const { entries, care } = shared.now;
  const [work] = workFor(entry, entries);
  const over = overText(entry, care.today);
  return (
    <a className="link-row" href={link(at(shared, { open: { is: 'noticed', id: keyOf(entry) } }))}>
      <strong>{formatOn(entry.on)}</strong>
      <span className="soft">{work ? `${over}: ${titleOf(work)}` : over}</span>
      <Arrow to="right" />
    </a>
  );
}

/** Somebody has worked on it since, and only the owner knows if it still does it. */
export function Helped({ entry, work, ...shared }: OfCar & { entry: NoticedEntry; work: Work }) {
  const fixed = () =>
    keep(
      shared,
      `“${nameOf(entry)}” is fixed.`,
      changed(work, { fixes: [...(work.fixes ?? []), entry.id] }),
      changed(entry, { over: { on: happenedOn(work), how: 'fixed' } }),
    );
  return (
    <section>
      <h2>Did this help?</h2>
      <ul className="rows">
        <li>
          <EntryRow {...shared} entry={work} />
        </li>
      </ul>
      <div className="actions">
        <button type="button" className="button" onClick={fixed}>
          That fixed it
        </button>
      </div>
    </section>
  );
}
