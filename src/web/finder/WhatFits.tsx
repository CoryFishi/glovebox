import { fitsOf, isNone, saidOf, type Fit } from '../../core/finder/fits.ts';
import { historyOf } from '../../core/finder/last.ts';
import { jobsTaking, suppliesFor, type Supply } from '../../core/finder/supplies.ts';
import type { Units } from '../../core/format.ts';
import { JOB_GROUPS, jobOf, type JobGroup, type JobId } from '../../core/jobs.ts';
import { factsOf, type Fact, type Model } from '../../core/models/index.ts';
import { factParts } from '../../core/models/value.ts';
import { listed, lower, unbroken } from '../../core/words.ts';
import { at, type OfCar } from '../actions.ts';
import { Arrow, Whole } from '../parts.tsx';
import { link } from '../route.ts';
import { pointsAt } from '../scene.ts';
import { PartRow } from './PartRow.tsx';
import { atMileage } from './shopping.ts';

/** Everything somebody may ask for at the counter, on one sheet. */
export function WhatFits(props: OfCar) {
  const { model } = props.now.care;
  return model ? <Sheet {...props} model={model} /> : <FromLog {...props} />;
}

const groupOf = (supply: Supply): JobGroup | undefined => jobOf(jobsTaking(supply)[0] ?? '')?.group;

function Sheet({ model, ...shared }: OfCar & { model: Model }) {
  const { units, now: { looks, care } } = shared;
  const known = suppliesFor(looks).map((supply) => ({ supply, fits: fitsOf(supply, care) }));
  const groups = JOB_GROUPS.flatMap(([group]) => {
    const own = known.filter(({ supply, fits }) => groupOf(supply) === group && saidOf(supply, fits, units).length > 0);
    return own.length > 0 ? [{ group, own: own.filter(({ fits }) => !isNone(fits)), none: own.filter(({ fits }) => isNone(fits)) }] : [];
  });
  const repairs = known.filter(({ supply, fits }) => !groupOf(supply) && fits.length > 0);
  return (
    <section className="what-fits">
      <h2>What fits this car</h2>
      <p className="soft">
        From the owner’s manual of the {model.name}, or from the catalog of the brand shown. <EngineHint {...shared} />
      </p>
      {groups.map(({ group, own, none }) => (
        <div key={group}>
          {own.length > 0 && <Rows {...shared} known={own} />}
          {[...new Set(none.map(({ fits }) => fits[0]!.value))].map((value) => (
            <p key={value} className="soft">
              {listed(none.filter(({ fits }) => fits[0]!.value === value).map(({ supply }, index) => (index === 0 ? supply.name : lower(supply.name))))}: {lower(value)}
            </p>
          ))}
        </div>
      ))}
      {repairs.length > 0 && (
        <details>
          <summary>
            <Arrow to="right" />
            Parts for repairs
          </summary>
          <Rows {...shared} known={repairs} />
        </details>
      )}
      <Rest {...shared} model={model} />
    </section>
  );
}

const Rows = ({ known, ...shared }: OfCar & { known: readonly { supply: Supply; fits: Fit[] }[] }) => (
  <ul className="rows part-rows specs">
    {known.map(({ supply, fits }) => (
      <PartRow key={supply.id} {...shared} supply={supply} fits={fits} />
    ))}
  </ul>
);

/** As long as nobody said which engine it has, both are named. */
export function EngineHint(shared: Pick<OfCar, 'now' | 'demo'>) {
  const { model, plan } = shared.now.care;
  if (!model || model.engines.length < 2 || model.engines.some(({ id }) => id === plan?.engine)) return null;
  return (
    <>
      This model came with {model.engines.length} engines.{' '}
      <a className="quiet whole" href={link(at(shared, { page: 'setup' }))}>
        Say which one it has
      </a>
    </>
  );
}

/** What the manual says about the work, and not about what to buy: how tight, how much pressure, what to do first. */
function Rest({ model, ...shared }: OfCar & { model: Model }) {
  const { units, now: { looks, care: { plan } } } = shared;
  // Wheel nuts belong to every job on the wheels. In one list, once is enough.
  const told = new Set<string>();
  const isNew = ({ name, value, supply }: Fact) => !supply && !told.has(name + value) && told.add(name + value);
  const groups = (Object.keys(model.facts) as JobId[]).flatMap((id) => {
    const job = jobOf(id);
    const facts = factsOf(model, id, plan?.engine).filter(isNew);
    return job && facts.length > 0 ? [{ job, facts }] : [];
  });
  return (
    <details className="manual-rest">
      <summary>
        <Arrow to="right" />
        More from the manual
      </summary>
      <ul className="rows">
        {groups.map(({ job, facts }) => (
          <li key={job.id}>
            <h3>
              <a href={link(at(shared, { open: { is: 'job', id: job.id } }))} {...pointsAt(looks, job.places)}>
                {job.short}
                <Arrow to="right" />
              </a>
            </h3>
            <dl>
              {facts.map(({ name, value }) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>
                    <Value units={units}>{value}</Value>
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      {model.tips.length > 0 && (
        <>
          <h3>Good to know</h3>
          <ul className="rows job-lines">
            {model.tips.map((tip) => (
              <li key={tip}>{unbroken(tip)}</li>
            ))}
          </ul>
        </>
      )}
    </details>
  );
}

/** '100 lb ft (140 N·m)' in one line, or '140 N·m (100 lb ft)' for owners who count like that. */
function Value({ children: value, units }: { children: string; units: Units }) {
  const { head, unit, rest } = factParts(value, units);
  const first = unit ? `${head} ${unit}` : head;
  return (
    <>
      {first && <strong>{first}</strong>}
      <Whole>{value.startsWith(first) ? value.slice(first.length) : ` (${rest})`}</Whole>
    </>
  );
}

/** Without a manual, what went in last time is the best that anybody knows. */
function FromLog(props: OfCar) {
  const { units, now } = props;
  const known = suppliesFor(now.looks).flatMap((supply) => {
    const { last } = historyOf(supply, now);
    return last ? [{ supply, last }] : [];
  });
  return (
    <section className="what-fits">
      <h2>{known.length > 0 ? 'What you had last time' : 'What fits this car'}</h2>
      <p className="soft">
        {known.length > 0
          ? 'As you wrote it into the log. Glovebox doesn’t have the manual of this car, so nothing else is known.'
          : 'Glovebox doesn’t have the manual of this car. When you log work, add the parts with their numbers. The next time they stand here.'}
      </p>
      {known.length > 0 && (
        <ul className="rows part-rows specs">
          {known.map(({ supply, last: { text, work } }) => (
            <PartRow key={supply.id} {...props} supply={supply} said={[{ large: '', small: text }]}>
              {atMileage(work, units)}
            </PartRow>
          ))}
        </ul>
      )}
    </section>
  );
}
