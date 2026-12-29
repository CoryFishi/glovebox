import { useMemo, type ReactNode } from 'react';
import { cluesOf, type Clues } from '../core/clues.ts';
import { explainBank } from '../core/codes.ts';
import { formatDay, formatReading } from '../core/format.ts';
import type { Problem } from '../core/places.ts';
import { SHOWN } from '../core/readings.ts';
import type { CodeList, Entry } from '../core/records.ts';
import { at, keep, planChecked, type OfCar } from './actions.ts';
import { CarView } from './CarView.tsx';
import { EntryRow } from './EntryRow.tsx';
import { Flag } from './parts.tsx';
import { ReadingList } from './Readings.tsx';
import { link } from './route.ts';
import { lit, together } from './scene.ts';
import type { Shown } from './shown.ts';
import { Older } from './When.tsx';
import { Ask, StopFirst } from './wrong/Around.tsx';
import { Shop } from './wrong/Shop.tsx';
import { RuledOut, Suspects, useSuspects, useTicking } from './wrong/Suspects.tsx';
import type { Suspect } from './wrong/suspects.ts';
import { faultText, stuckText, suspectsText } from './wrong/words.ts';
import './wrong/wrong.css';

const STATES: Record<CodeList, string> = {
  stored: 'Stored: the car has confirmed this fault.',
  pending: 'Pending: seen, but not confirmed yet.',
  permanent: 'Permanent: stays until the car has seen for itself that the fault is gone.',
};

/** One thing that needs a look: what it means, how urgent it is, where to start and what the log knows about it. */
export function ProblemPage({ shown, problem, ...shared }: OfCar & { shown: Shown; problem: Problem }) {
  const { now, units } = shared;
  const { looks, entries } = now;
  const { checkUp, earlier, problems } = shown;
  const { title, means, codes, driving, main, note, readings, ruledOut } = problem;
  const { freezeFrame } = checkUp;
  /** An older check-up is only there to read. */
  const isNewest = shown.index === 0;
  const clues = useMemo(() => cluesOf(problem, checkUp, earlier, entries, looks), [problem, checkUp, earlier, entries, looks]);

  const suspects = problem.suspects.map(({ place, ...cause }, index): Suspect => ({ number: index + 1, cause: { ...cause, place: place?.id ?? null }, place }));
  const { view, list } = useSuspects(suspects, 1);
  const { area, isFine, takeBack } = useTicking(suspects, ruledOut, (fine, text) => keep(shared, text, planChecked(now, problem, fine)));
  const isNext = suspects.length === 0 && ruledOut.length > 0;
  const forShop = faultText(problem, clues.noticed, now);
  // Where the car itself points is not always the first thing to check. Once something is ruled out, only what is left counts.
  const isFirst = !suspects[0]?.place;
  const own = isFirst || ruledOut.length === 0 ? lit(looks, [main?.id]).map((mark) => (isFirst ? { ...mark, tone: 'look' as const } : mark)) : [];
  return (
    <>
      <CarView {...shared} {...view} problems={problems} marks={together([...view.marks, ...own])} focus={view.focus ?? main?.parts ?? null} glass />
      <Older {...shared} shown={shown} />
      <h1 tabIndex={-1}>
        <Flag />
        {title}
      </h1>
      <StopFirst driving={driving} />
      <div className="wrong-told">
        <p className="lead">{means}</p>
        {driving?.advice === 'soon' && <p>{driving.text}</p>}
      </div>

      <div className="wrong-work" ref={area}>
        {suspects.length > 0 && (
          <section>
            <h2>Usual suspects</h2>
            <p className="soft">{suspectsText(suspects.length, isNewest ? ruledOut.length : null)}</p>
            <Suspects
              {...shared}
              {...list}
              faults={problems.filter(({ id }) => id !== problem.id)}
              noticed={isNewest ? clues.noticed : []}
              {...(isNewest && { onFine: ({ text }) => isFine(text) })}
            />
            {isNewest && (
              <Ask {...shared} question={(car) => `The last check-up of ${car} says “${title}”. What should I check ${ruledOut.length > 0 ? 'next' : 'first'}, and how?`}>
                {stuckText(suspects.length)}
              </Ask>
            )}
          </section>
        )}
        {isNext && <Shop {...shared} text={forShop} isNext />}
        {ruledOut.length > 0 && <RuledOut causes={ruledOut} onBack={takeBack} />}
      </div>

      {isNewest && <InLog {...shared} problem={problem} clues={clues} />}

      {(main || note) && (
        <section>
          <h2>Where to look</h2>
          {main && (
            <p>
              <strong>{main.name}.</strong> {main.what}
            </p>
          )}
          {note && <p className="soft">{note}</p>}
        </section>
      )}

      {readings.length > 0 && (
        <section>
          <h2>What the car measured</h2>
          <ReadingList ids={readings} checkUp={checkUp} earlier={earlier} units={units} />
        </section>
      )}

      {codes.length > 0 && (
        <section>
          <h2>{codes.length === 1 ? 'The code' : 'The codes'}</h2>
          <ul className="codes">
            {codes.map(({ code, meaning, state, since }) => (
              <li key={code}>
                <h3>
                  <span className="code">{code}</span> {meaning}
                </h3>
                <p className="soft">{[STATES[state], `First seen on ${formatDay(since)}.`, explainBank(meaning)].filter(Boolean).join(' ')}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {freezeFrame && codes.some(({ code }) => code === freezeFrame.code) && (
        <section>
          <h2>When this code was set</h2>
          <dl className="pairs">
            {SHOWN.map(({ id, name, unit }) => {
              const value = freezeFrame.readings[id];
              return value === undefined ? null : (
                <div key={id}>
                  <dt>{name}</dt>
                  <dd>{formatReading(id, value, unit, units)}</dd>
                </div>
              );
            })}
          </dl>
        </section>
      )}

      {isNewest && !isNext && <Shop {...shared} text={forShop} isNext={false} />}
    </>
  );
}

/** Work and other signs that belong to it, and the place for the repair. */
function InLog({ problem, clues: { since, before, noticed }, ...shared }: OfCar & { problem: Problem; clues: Clues }) {
  const listOf = (told: ReactNode, found: Entry[]) =>
    found.length > 0 && (
      <>
        <p>{told}</p>
        <ul className="rows">
          {found.map((entry) => (
            <li key={entry.id}>
              <EntryRow {...shared} entry={entry} />
            </li>
          ))}
        </ul>
      </>
    );
  return (
    <section>
      <h2>In your log</h2>
      {listOf('Done since the last check-up. A new one shows if it helped.', since)}
      {listOf('Done shortly before it began. Check what was taken apart then.', before)}
      {listOf('You also noticed this. Both can come from the same parts.', noticed)}
      {since.length + before.length + noticed.length === 0 && <p>Nothing about it yet. Once you’ve tried something, log it. The next check-up shows if it helped.</p>}
      <div className="actions">
        <a className="button" href={link(at(shared, { page: 'new', kind: 'work', about: problem.main ? { places: [problem.main.id] } : {} }))}>
          Log a repair
        </a>
        {since.length > 0 && (
          <a className="button" href={link(at(shared, { page: 'check-up' }))}>
            Run a check-up
          </a>
        )}
      </div>
    </section>
  );
}
