import { useState, type ReactNode } from 'react';
import { dueText, type Care } from '../core/care.ts';
import type { Units } from '../core/format.ts';
import type { Suggestion } from '../core/suggestions.ts';
import { lower } from '../core/words.ts';
import { at, bringBack, putOff, tick, type OfCar } from './actions.ts';
import { openOf } from './marks.ts';
import { Arrow, Flag } from './parts.tsx';
import { keyOf, link, type Route } from './route.ts';
import { whileOn } from './scene.ts';

interface Props extends OfCar {
  /** As many of them as may be told by now, the most important first. */
  suggestions: Suggestion[];
  /** The one the mouse or the keyboard is on. */
  onRow: (suggestion: Suggestion | null) => void;
}

/** As many as somebody can take in at once. What needs a look is never folded away. */
const FEW = 5;

/** What a good mechanic would tell the owner today. */
export function NextUp({ suggestions, onRow, ...shared }: Props) {
  const { care, later } = shared.now;
  const [isAll, setAll] = useState(false);
  const urgent = suggestions.filter(({ look }) => look).length;
  const visible = isAll ? suggestions : suggestions.slice(0, Math.max(FEW, urgent + 2));
  const hidden = suggestions.length - visible.length;
  return (
    <section>
      <h2>Next up</h2>
      {suggestions.length > 0 ? (
        <ol className="rows next">
          {visible.map((suggestion, index) => (
            <li key={suggestion.id} {...whileOn(suggestion, onRow)}>
              {suggestion.look ? (
                <LookRow to={pageFor(suggestion, shared)} number={index + 1} title={suggestion.title}>
                  {suggestion.why}
                </LookRow>
              ) : (
                <Ordinary {...shared} suggestion={suggestion} />
              )}
            </li>
          ))}
        </ol>
      ) : (
        <Nothing next={nextJob(care, shared.units)} />
      )}
      {hidden > 0 && (
        <button type="button" className="quiet more-rows" onClick={() => setAll(true)}>
          Show {hidden} more
        </button>
      )}
      {later.length > 0 && <Later {...shared} later={later} />}
    </section>
  );
}

interface LookProps {
  to: Route;
  /** The one it has in the car. */
  number?: number;
  title: string;
  children: ReactNode;
}

/** Something that needs a look, for a list in `.rows`. */
export function LookRow({ to, number, title, children }: LookProps) {
  return (
    <a className="problem-row" href={link(to)}>
      <Flag {...(number !== undefined && { number })} />
      <strong>{title}</strong>
      <span className="soft">{children}</span>
      <Arrow to="right" />
    </a>
  );
}

/** Something to do, with a box to tick off where that says it all. */
function Ordinary({ suggestion, ...shared }: OfCar & { suggestion: Suggestion }) {
  const { about, title, why } = suggestion;
  const [isDone, setDone] = useState(false);
  const jobs = about.is === 'service' ? about.service.items.slice(0, 1).map(({ job }) => job.id) : about.is === 'job' ? [about.job] : [];
  function finish(todo: Parameters<typeof tick>[1]) {
    setDone(true);
    // Long enough to see the box filled before the row goes away.
    setTimeout(() => tick(shared, todo), 320);
  }
  return (
    <>
      <a className="problem-row" href={link(pageFor(suggestion, shared))}>
        {about.is === 'to-do' || jobs.length > 0 ? <span /> : <i className="dot" />}
        <strong>{title}</strong>
        <span className="soft">{why}</span>
      </a>
      {about.is === 'to-do' && (
        <span className="tick-off">
          <button type="button" className={isDone ? 'box done' : 'box'} aria-label={`Done: ${title}`} title="Tick it off" disabled={isDone} onClick={() => finish(about.todo)} />
        </span>
      )}
      {jobs.length > 0 && (
        <span className="tick-off">
          <a className="box" aria-label={`Log it as done: ${title}`} title="Log it as done" href={link(at(shared, { page: 'new', kind: 'work', about: { jobs } }))} />
        </span>
      )}
      <span className="not-now">
        <button type="button" className="quiet" aria-label={`Not now: ${title}`} onClick={() => putOff(shared, suggestion)}>
          Not now
        </button>
      </span>
    </>
  );
}

function Later({ later, ...shared }: OfCar & { later: Suggestion[] }) {
  return (
    <details>
      <summary>
        <Arrow to="right" />
        {later.length === 1 ? 'One put off' : `${later.length} put off`}
      </summary>
      <ul className="rows put-off">
        {later.map((suggestion) => (
          <li key={suggestion.id}>
            <p>
              {suggestion.title}{' '}
              <button type="button" className="quiet" aria-label={`Bring it back: ${suggestion.title}`} onClick={() => bringBack(shared, suggestion)}>
                Bring it back
              </button>
            </p>
          </li>
        ))}
      </ul>
    </details>
  );
}

const Nothing = ({ next }: { next: string | null }) => <p>Nothing to do right now.{next && ` Next comes: ${lower(next)}.`}</p>;

/** What the care plan has next, though not yet: 'Monthly look-over, Jan 2027'. */
export function nextJob(care: Care, units: Units): string | null {
  const [first] = care.items.filter(({ state }) => state === 'soon' || state === 'later').sort((a, b) => a.left - b.left);
  return first ? `${first.job.short}, ${lower(dueText(first, care, units))}` : null;
}

/** Where a suggestion leads. */
export function pageFor(suggestion: Suggestion, shared: Pick<OfCar, 'now' | 'demo'>): Route {
  const { about } = suggestion;
  const open = openOf(suggestion);
  if (open) return at(shared, { open });
  if (about.is === 'to-do') return at(shared, { page: 'edit', entry: keyOf(about.todo) });
  if (about.is === 'mileage') return at(shared, { page: 'new', kind: 'mileage' });
  if (about.is === 'shopping') return at(shared, { tab: 'parts' });
  return at(shared, about.is === 'check-up' || about.is === 'setup' ? { page: about.is } : { tab: 'care' });
}
