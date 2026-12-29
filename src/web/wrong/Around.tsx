import type { ReactNode } from 'react';
import { faultsAt } from '../../core/clues.ts';
import { dayOf } from '../../core/days.ts';
import { onDay } from '../../core/logbook.ts';
import type { Problem } from '../../core/places.ts';
import { checkUpFor, type Symptom } from '../../core/symptoms.ts';
import { at, type OfCar } from '../actions.ts';
import { ForClaude } from '../ForClaude.tsx';
import { LookRow } from '../NextUp.tsx';
import { Flag } from '../parts.tsx';
import { link } from '../route.ts';

/** What stands around the suspects: whether to drive, what the car says about it, and whom to ask. */

/** Before everything else, because it can't wait until somebody has read the rest. */
export function StopFirst({ driving, flag = false }: Pick<Symptom, 'driving'> & { flag?: boolean }) {
  if (driving?.advice !== 'stop') return null;
  // Where the advice begins with the same words, they are the heading. 'Don’t drive it yet. Don’t drive …' sounds like a machine.
  const [, first = 'Don’t drive it yet', rest = driving.text] = /^(Don’t drive[^.]*)\. ?(.*)$/.exec(driving.text) ?? [];
  return (
    <section className="wrong-stop">
      <h2>
        {flag && <Flag />}
        {first}
      </h2>
      {rest && <p>{rest}</p>}
    </section>
  );
}

export function Driving({ driving }: Pick<Symptom, 'driving'>) {
  if (driving?.advice !== 'soon') return null;
  // Nobody asks whether to keep driving with a car that doesn't start.
  const [, jump, then = driving.text] = /^(After a jump start), (.+)$/.exec(driving.text) ?? [];
  return (
    <section>
      <h2>{jump ?? 'Can I keep driving?'}</h2>
      <p>{then.charAt(0).toUpperCase() + then.slice(1)}</p>
    </section>
  );
}

/** For whoever is stuck. `children` say with what. */
export const Ask = ({ children, ...asking }: Parameters<typeof ForClaude>[0] & { children: ReactNode }) => (
  <p className="soft">
    {children} <ForClaude {...asking} />
  </p>
);

interface CarSaysProps extends OfCar {
  /** `null` for something in the owner's own words. Then nobody knows if the car notices it. */
  symptom: Symptom | null;
  /** Where it can come from. */
  places: readonly string[];
  /** Which of these are left, once the owner has ruled something out. */
  left?: readonly string[];
  /** The day it began. Missing for something that isn't in the log. */
  since?: string;
}

/** What the last check-up found in the same places, or whether a new one can tell more. */
export function CarSays({ symptom, places, left = places, since, ...shared }: CarSaysProps) {
  const { takesAdapter, checkUps, problems, suggestions, care } = shared.now;
  const faults = faultsAt(places, problems);
  const helps = !takesAdapter ? 'blind' : symptom ? checkUpFor(symptom) : 'yes';
  if (faults.length === 0 && helps === 'blind') return null;

  if (faults.length > 0) {
    return (
      <section>
        <h2>What the car says</h2>
        <p>
          The last check-up found {faults.length === 1 ? 'this' : 'these'}. {fitText(faults, left)}
        </p>
        <ul className="rows">
          {faults.map(({ id, title, means }) => (
            <li key={id}>
              {/* Without its number from the overview, because the numbers here belong to the suspects. */}
              <LookRow to={at(shared, { open: { is: 'problem', id } })} title={title}>
                {suggestions.find(({ about }) => about.is === 'problem' && about.problem.id === id)?.why ?? means}
              </LookRow>
            </li>
          ))}
        </ul>
      </section>
    );
  }
  const last = checkUps[0] && dayOf(checkUps[0].at);
  return (
    <section>
      <h2>What the car says</h2>
      <p>{checkUpText(helps, last, since)}</p>
      {helps !== 'later' && last !== care.today && (
        <div className="actions">
          <a className="button" href={link(at(shared, { page: 'check-up' }))}>
            Run a check-up
          </a>
        </div>
      )}
    </section>
  );
}

function fitText(faults: readonly Problem[], left: readonly string[]): string {
  // The fault is still there, so something may have been missed.
  if (faultsAt(left, faults).length === 0) return `You’ve ruled out what ${faults.length === 1 ? 'both' : 'they'} have in common. A second look there can help.`;
  return faults.length === 1 ? 'Both can come from the same part.' : 'They may belong together.';
}

function checkUpText(helps: ReturnType<typeof checkUpFor>, last: string | undefined, since: string | undefined): string {
  if (helps === 'later') return 'Leave the check-up for later, when it’s safe to start the car again.';
  if (helps === 'standing') return 'It has stored why the light flashes. For a check-up, switch the ignition on, but don’t start the engine.';
  if (!last) return 'Its computer may know more about this. A check-up reads what it has stored.';
  const nothing = `The last check-up, ${onDay(last)}, found nothing that fits.`;
  if (!since) return `${nothing} If this is newer, run another one.`;
  return last < since ? 'The last check-up was before this began. A new one can show more.' : `${nothing} That doesn’t rule anything out.`;
}
