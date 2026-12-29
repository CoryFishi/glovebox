import type { ReactNode } from 'react';
import { codesOf, findingsOf, untold } from '../core/compare.ts';
import { dayOf, formatOn } from '../core/days.ts';
import type { Units } from '../core/format.ts';
import { whyNoCheckUp } from '../core/now.ts';
import { listed } from '../core/words.ts';
import { About } from './About.tsx';
import { at, drop, type OfCar } from './actions.ts';
import { CarView } from './CarView.tsx';
import { numberOf, problemMarks } from './marks.ts';
import { LookRow } from './NextUp.tsx';
import { Readings } from './Readings.tsx';
import { goInstead, link } from './route.ts';
import { pointAtParts, together } from './scene.ts';
import type { Shown } from './shown.ts';
import { When } from './When.tsx';

interface Props extends OfCar {
  shown: Shown | undefined;
  /** The few most important values, where they don't stand over the picture. */
  vitals: ReactNode;
  onUnits: (units: Units) => void;
}

/** What the car said itself, in the newest check-up or in an older one. */
export function CheckUps({ shown, vitals, onUnits, ...shared }: Props) {
  const { looks, takesAdapter } = shared.now;
  if (!shown && !takesAdapter) {
    return (
      <>
        <CarView {...shared} />
        <p>{whyNoCheckUp(looks)} The log and the care plan work without it.</p>
        <p>
          <a className="quiet" href={link(at(shared, { page: 'check-up' }))}>
            Try it anyway
          </a>
        </p>
      </>
    );
  }
  if (!shown) {
    return (
      <>
        <CarView {...shared} />
        <p>There is no check-up yet. The first one shows how the car is now. Later ones show what has changed.</p>
        <p className="soft">It takes a Bluetooth LE adapter in the car’s diagnostic socket and about a minute.</p>
      </>
    );
  }
  const { checkUp, earlier, problems } = shown;
  const missing = untold(checkUp);
  const quiet = missing.length === 0 && codesOf(checkUp).size === 0 && problems.length === 0;
  const changes = findingsOf(checkUp, earlier, shared.units).filter(({ look }) => !look);
  function remove() {
    drop(shared, `Deleted the check-up from ${formatOn(dayOf(checkUp.at))}.`, checkUp);
    goInstead(at(shared, { tab: 'readings' }));
    document.getElementById('tab-readings')?.focus();
  }
  return (
    <>
      <CarView {...shared} glass problems={problems} marks={together(problemMarks(shown, shared.now.suggestions))} />
      <section>
        <When {...shared} shown={shown} />
        {vitals}
        {problems.length > 0 && (
          <ol className="rows">
            {problems.map((problem) => (
              <li key={problem.id}>
                <LookRow to={at(shared, { open: { is: 'problem', id: problem.id } })} number={numberOf(problem, shown, shared.now.suggestions)} title={problem.title}>
                  {[problem.main?.name, ...problem.codes.map(({ code }) => code)].filter(Boolean).join(', ')}
                </LookRow>
              </li>
            ))}
          </ol>
        )}
        {missing.length > 0 && <p>The car didn’t answer when asked for its {listed(missing)} codes, so there may be some.</p>}
        {quiet && <p>The car reported no trouble codes.</p>}
      </section>

      <section>
        <h2>What changed</h2>
        {changes.length > 0 && (
          <ul className="changes">
            {changes.map(({ text }) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        )}
        {changes.length === 0 && earlier.length > 0 && <p>Nothing worth mentioning.</p>}
        {earlier.length === 0 && <p>This is the first check-up, so there is nothing to compare it with.</p>}
      </section>

      <Readings checkUp={checkUp} earlier={earlier} looks={looks} units={shared.units} onUnits={onUnits} onPoint={(parts) => pointAtParts(looks, parts)} />
      <About checkUp={checkUp} say={shared.say} onDelete={remove} />
    </>
  );
}
