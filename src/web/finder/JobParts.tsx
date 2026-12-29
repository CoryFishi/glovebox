import { useLayoutEffect, useRef } from 'react';
import { needsEngine, sourcesOf } from '../../core/finder/fits.ts';
import { historyOf } from '../../core/finder/last.ts';
import { boughtSince, onList } from '../../core/finder/list.ts';
import { tellOf } from '../../core/finder/supplies.ts';
import type { Take } from '../../core/finder/takes.ts';
import type { Job } from '../../core/jobs.ts';
import { listed } from '../../core/words.ts';
import { at, type OfCar } from '../actions.ts';
import { link } from '../route.ts';
import { Listed, PartRow } from './PartRow.tsx';
import { putOn, putText } from './shopping.ts';
import { EngineHint } from './WhatFits.tsx';

interface Props extends OfCar {
  job: Job;
  takes: readonly Take[];
}

/** What a job takes from the store, and the way onto the shopping list. Shops bring their own parts, so for them it only says what fits. */
export function JobParts({ job, takes, ...shared }: Props) {
  const { now } = shared;
  const isShop = job.effort === 'shop';
  const open = takes.filter(({ supply, when }) => !when && !onList(supply, now) && !boughtSince(supply, now));
  // One button is enough for one part.
  const isAlone = takes.length === 1 && open.length === 1;
  const isButton = isAlone || open.length > 1;
  const fits = takes.flatMap((take) => take.fits);
  const area = useRef<HTMLDivElement>(null);
  const isPressed = useRef(false);
  useLayoutEffect(() => {
    // The pressed button is gone, and the keyboard goes on from what took its place.
    if (isPressed.current) area.current?.querySelector('a')?.focus({ preventScroll: true });
    isPressed.current = false;
  }, [open.length]);
  return (
    <>
      <ul className="rows part-rows">
        {takes.map((take) => {
          const { supply, when } = take;
          return (
            <PartRow key={supply.id} {...shared} supply={supply} fits={take.fits} said={take.fits.length === 0 ? [{ large: '', small: when ? '' : hintFor(take, now) }] : undefined} side={!isShop && !isAlone && <Listed {...shared} supply={supply} job={job.id} />}>
              {when}
            </PartRow>
          );
        })}
      </ul>
      {!isShop && (isButton || takes.some(({ supply }) => onList(supply, now))) && (
        <div className="actions" ref={area}>
          {isButton ? (
            <button
              type="button"
              className="button"
              onClick={() => {
                isPressed.current = true;
                putOn(shared, open.map(({ supply }) => ({ wanted: supply, job: job.id })));
              }}
            >
              {putText(open.length)}
            </button>
          ) : (
            <a className="quiet" href={link(at(shared, { tab: 'parts' }))}>
              See your shopping list
            </a>
          )}
        </div>
      )}
      {fits.length > 0 && (
        <p className="soft">
          From {listed(sourcesOf(fits).map(({ name }) => name))}. {needsEngine(fits, now.care) && <EngineHint {...shared} />}
        </p>
      )}
    </>
  );
}

/** Where nobody has written down what fits: what went in last time, or how to find it out. */
function hintFor({ supply }: Take, now: OfCar['now']): string {
  const { last } = historyOf(supply, now);
  return last ? `Last time: ${last.text}` : tellOf(supply);
}
