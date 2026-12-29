import { fitsOf, needsEngine } from '../../core/finder/fits.ts';
import type { Supply } from '../../core/finder/supplies.ts';
import { storeCar, storesFor, wordsFor, type Offer, type StoreCar } from '../../core/finder/where.ts';
import { listed } from '../../core/words.ts';
import type { OfCar } from '../actions.ts';
import { Whole } from '../parts.tsx';
import { EngineHint } from './WhatFits.tsx';

/** Every store that has it for this car, each a click away from its own search. */
export function Stores({ wanted, ...shared }: OfCar & { wanted: Supply | string }) {
  const { now } = shared;
  // The numbers above ask for the engine already, if they depend on it.
  const isAsked = typeof wanted !== 'string' && needsEngine(fitsOf(wanted, now.care), now.care);
  const groups = new Map<string, Offer[]>();
  for (const offer of storesFor(wanted, now)) groups.set(offer.store.what, [...(groups.get(offer.store.what) ?? []), offer]);
  return (
    <section>
      <h2>Where to get it</h2>
      <p>
        <Whole>{pickText(storeCar(now), !now.care.model)}</Whole> {!isAsked && <EngineHint {...shared} />}
      </p>
      <ul className="rows stores">
        {[...groups].map(([what, own]) => (
          <li key={what}>
            <p className="store-names">
              {own.map(({ store: { id, name }, link }) => (
                <a key={id} href={link} target="_blank" rel="noreferrer">
                  {name}
                  <Outside />
                </a>
              ))}
            </p>
            <p className="soft">{[what, ...new Set(own.flatMap(({ store: { tip } }) => (tip && !isAboutCar(tip) ? [tip.replace(/\.$/, '')] : [])))].join('. ')}.</p>
          </li>
        ))}
      </ul>
      <p className="soft">If one of them finds nothing, type “{wordsFor(wanted, now)}” into its search.</p>
    </section>
  );
}

/** Out of Glovebox. */
const Outside = () => (
  <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
    <path d="M2 10 10 2M4 2h6v6" fill="none" stroke="currentColor" strokeWidth="1.75" />
  </svg>
);

/** Above the list this is said once, and with the car to choose. */
const isAboutCar = (tip: string) => /\bchoose (?:it|your car)\b/i.test(tip);

function pickText({ year, make, model, engine }: StoreCar, isUnknown: boolean): string {
  const car = [year, make, model].filter(Boolean).join(' ');
  const missing = [!year && 'year', !make && 'make', !model && 'model', engine === null && 'engine'].filter((name) => name !== false);
  const known = [car, engine].filter(Boolean).join(', ');
  const open = missing.length > 0 ? `its ${listed(missing)}` : '';
  const sticker = isUnknown && engine === null ? ' The sticker under the hood names the size of the engine.' : '';
  return `Each of these opens the store’s own search. Choose your car there: ${[known, open].filter(Boolean).join(' and ')}.${sticker}`;
}
