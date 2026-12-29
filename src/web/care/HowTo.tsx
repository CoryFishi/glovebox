import type { ReactNode } from 'react';
import { isPart, takesOf, type Take } from '../../core/finder/takes.ts';
import type { Units } from '../../core/format.ts';
import { carefulOf, type Effort, type Job } from '../../core/jobs.ts';
import { factsOf, resetOf, type Fact } from '../../core/models/index.ts';
import { factParts } from '../../core/models/value.ts';
import { placesOf } from '../../core/places.ts';
import { unbroken } from '../../core/words.ts';
import { JobParts } from '../finder/JobParts.tsx';
import { EngineHint } from '../finder/WhatFits.tsx';
import { pointsAt } from '../scene.ts';
import type { OfJob } from './JobPage.tsx';

const EFFORT: Record<Effort, string> = {
  easy: 'Anyone can do it.',
  some: 'You can do it at home with a few tools.',
  hard: 'For somebody with experience. Otherwise, let a shop do it.',
  shop: 'A job for a shop.',
};

interface Props extends OfJob {
  /** The step whose part the camera is on. */
  step: number | null;
  onStep: (step: number | null) => void;
}

/** What the job takes and how it goes. */
export function HowTo({ job, item, step, onStep, ...shared }: Props) {
  const { looks, care } = shared.now;
  const { effort, needs, steps } = job;
  const isShop = effort === 'shop';
  const careful = carefulOf(job, looks);
  const reset = resetOf(job.id, care.model);
  // What a shop needs is only worth a look if it says what fits this car.
  const takes = takesOf(job.id, shared.now).filter(({ fits }) => !isShop || fits.length > 0);
  const tools = needs.filter((line) => !isPart(line));
  return (
    <>
      <section>
        <h2>What it takes</h2>
        <p>{EFFORT[effort]}</p>
        <Facts {...shared} job={job} item={item} takes={takes} />
        {isShop && takes.length > 0 && <JobParts {...shared} job={job} takes={takes} />}
      </section>
      {needs.length > 0 && (
        <section>
          <h2>You need</h2>
          {takes.length > 0 && <JobParts {...shared} job={job} takes={takes} />}
          {tools.length > 0 && (
            <>
              {takes.length > 0 && <h3>Tools</h3>}
              <Lines lines={tools} />
            </>
          )}
        </section>
      )}
      {careful.length > 0 && (
        <section>
          <h2>{isShop ? 'What to ask the shop' : 'Before you start'}</h2>
          <Lines lines={careful} strong />
        </section>
      )}
      {steps.length > 0 && (
        <section>
          <h2>Step by step</h2>
          {steps.some(({ place }) => place) && <p className="soft">Pick a step to see its place in the car.</p>}
          <ol className="steps job-steps">
            {steps.map(({ text, place: id }, index) => {
              const place = placesOf(looks).find((one) => one.id === id);
              const isNew = id !== steps[index - 1]?.place;
              return (
                <li key={text}>
                  {place ? (
                    <button type="button" aria-pressed={index === step} onClick={() => onStep(index === step ? null : index)} {...pointsAt(looks, [place.id])}>
                      {unbroken(text)}
                      {isNew && <span className="soft">{place.name}</span>}
                    </button>
                  ) : (
                    <p>{unbroken(text)}</p>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      )}
      {reset && (
        <section>
          <h2>Reset the car’s reminder</h2>
          <ol className="steps">
            {reset.map((text) => (
              <li key={text}>{unbroken(text)}</li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}

const Lines = ({ lines, strong = false }: { lines: string[]; strong?: boolean }) => (
  <ul className={strong ? 'rows job-lines strong' : 'rows job-lines'}>
    {lines.map((line) => (
      <li key={line}>{unbroken(line)}</li>
    ))}
  </ul>
);

export function Signs({ signs }: Pick<Job, 'signs'>) {
  if (signs.length === 0) return null;
  return (
    <section>
      <h2>Signs that it’s time</h2>
      <Lines lines={signs} />
    </section>
  );
}

/** What the manual says about the work itself. What to buy for it stands with the parts. */
function Facts({ job, takes, ...shared }: OfJob & { takes: readonly Take[] }) {
  const { units, now: { care: { model, plan } } } = shared;
  const isTold = ({ supply }: Fact) => takes.some((take) => [supply].flat().includes(take.supply.id));
  const facts = factsOf(model, job.id, plan?.engine).filter((fact) => !isTold(fact));
  if (!model || facts.length === 0) return null;
  const engineFor = ({ engine }: Fact) => (engine === plan?.engine ? undefined : model.engines.find(({ id }) => id === engine)?.name);
  return (
    <>
      <FactList facts={facts.map((fact) => ({ ...fact, name: engineFor(fact) ? `${fact.name}, with the ${engineFor(fact)}` : fact.name }))} units={units} />
      <p className="soft">
        From the owner’s manual of the {model.name}. {facts.some(engineFor) && <EngineHint {...shared} />}
      </p>
    </>
  );
}

interface Told extends Pick<Fact, 'name' | 'value'> {
  note?: string | undefined;
}

/** What the manual names, large enough to find it again at a glance. */
export const FactList = ({ facts, units }: { facts: Told[]; units: Units }) => (
  <dl className="job-facts">
    {facts.map((fact) => (
      <FactOf key={fact.name + fact.value} fact={fact}>
        {factParts(fact.value, units)}
      </FactOf>
    ))}
  </dl>
);

/** Two that are no longer than this fit next to each other. */
export const LONGEST_HALF = 12;

function FactOf({ fact: { name, note }, children: { head, unit, rest } }: { fact: Told; children: ReturnType<typeof factParts> }): ReactNode {
  const isWide = head === '' || head.length + unit.length > LONGEST_HALF;
  return (
    <div className={isWide ? 'wide' : undefined}>
      <dt>{name}</dt>
      <dd>
        {head && (
          <strong>
            {head}
            {unit && <small> {unit}</small>}
          </strong>
        )}
        {rest && <span className={head ? 'soft' : undefined}>{head ? ` ${rest}` : rest}</span>}
        {note && <p className="soft">{note}</p>}
      </dd>
    </div>
  );
}
