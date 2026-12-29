import { useState, type MouseEvent, type ReactNode } from 'react';
import { everyText, lastDoneText, otherJobs, unrecorded, type CareItem } from '../../core/care.ts';
import { formatOn } from '../../core/days.ts';
import { formatDistance, formatGuess } from '../../core/format.ts';
import { JOB_GROUPS, type Effort, type Job } from '../../core/jobs.ts';
import { happenedOn, only } from '../../core/records.ts';
import { listed } from '../../core/words.ts';
import { at, keep, planJob, type OfCar } from '../actions.ts';
import { CarView } from '../CarView.tsx';
import { Arrow } from '../parts.tsx';
import { link } from '../route.ts';
import { pointsAt } from '../scene.ts';
import './care.css';
import { useFew } from './few.tsx';
import { marksOf, PutOff, VisitRow } from './VisitRow.tsx';
import { groupsOf, type Visit } from './visits.ts';

/** The names of more jobs than this would hide the car. */
const MOST_MARKS = 3;

/** What the car needs and when. */
export function Care(props: OfCar) {
  const { looks, care } = props.now;
  const { now, catchUp, soon, later } = groupsOf(care);
  const missing = unrecorded(care);
  /** The visit whose jobs are unfolded. */
  const [open, setOpen] = useState<string | null>(null);
  const unfolded = [...now, ...catchUp, ...soon, ...later].find(({ id }) => id === open);
  const marks = unfolded ? marksOf(unfolded.items, looks) : marksOf([...now, ...soon].flatMap(({ items }) => items.slice(0, 1)), looks).slice(0, MOST_MARKS);

  const rows = { ...props, open, onOpen: setOpen };
  const isBlank = care.mileage.last === null && only(props.now.entries, 'work').length === 0;
  const isCalm = now.length + catchUp.length + soon.length + missing.length === 0 && care.mileage.now !== null;
  return (
    <>
      <CarView {...props} marks={marks} fewer={marks.slice(0, 1)} />
      {isBlank ? <Start {...props} /> : <Basis {...props} />}
      {isCalm && <p className="lead">Nothing is due right now.</p>}
      {now.length > 0 && <Visits {...rows} title="Now" visits={now} />}
      {catchUp.length > 0 && <CatchUp {...props} items={catchUp.flatMap(({ items }) => items)} />}
      {soon.length > 0 && <Visits {...rows} title="Soon" visits={soon} />}
      {later.length > 0 && <Visits {...rows} title="Later" visits={later} />}
      <WhenAsked {...props} />
      {missing.length > 0 && <NotLogged {...props} items={missing} isBlank={isBlank} />}
      <More {...props} />
    </>
  );
}

interface VisitsProps extends OfCar {
  title: string;
  visits: Visit[];
  open: string | null;
  onOpen: (visit: string | null) => void;
}

function Visits({ title, visits, open, onOpen, ...shared }: VisitsProps) {
  const { few, list, more } = useFew(visits);
  return (
    <section>
      <h2>{title}</h2>
      <ul className="rows care-list" ref={list}>
        {few.map((visit) => (
          <li key={visit.id}>
            <VisitRow {...shared} visit={visit} isOpen={visit.id === open} onOpen={onOpen} />
          </li>
        ))}
      </ul>
      {more}
    </section>
  );
}

const WHO: Record<Effort, string> = {
  easy: 'Anyone can do it',
  some: 'At home, with a few tools',
  hard: 'With experience, or at a shop',
  shop: 'At a shop',
};

/** Jobs that nobody can date. What helps to begin is who can do them, so the easy ones come first. */
function CatchUp({ items, ...shared }: OfCar & { items: CareItem[] }) {
  const ease = ({ job }: CareItem) => (job.id === 'oil' ? -1 : Object.keys(WHO).indexOf(job.effort));
  const { few, list, more } = useFew([...items].sort((a, b) => ease(a) - ease(b)));
  const waiting = shared.now.later.find(({ about }) => about.is === 'catch-up');
  return (
    <section>
      <h2>Catch up</h2>
      <p>Nobody knows when these were last done, so they count as due. Do them one by one and log each. From then on, the plan knows.</p>
      {waiting && <PutOff {...shared} suggestion={waiting} />}
      <ul className="rows" ref={list}>
        {few.map(({ job }) => (
          <li key={job.id}>
            <JobRow {...shared} job={job}>
              {WHO[job.effort]}
            </JobRow>
          </li>
        ))}
      </ul>
      {more}
    </section>
  );
}

/** What the plan goes by, so nobody takes an estimate for a promise. */
function Basis(props: OfCar) {
  const { units, now: { care: { model, plan, today, mileage: { last, now, pace, assumed } } } } = props;
  const source = model ? `By the owner’s manual of the ${model.name}, for ${plan?.use === 'hard' ? 'hard' : 'normal'} use` : 'By common rules';
  const known = now !== null && `${last?.on === today ? formatDistance(now, units) : `about ${formatGuess(now, units)}`} today and ${assumed ? 'the usual ' : ''}${formatDistance(pace, units)} a day`;
  return (
    <p className="soft">
      {source}
      {known ? `, with ${known}.` : '. It doesn’t know the mileage yet.'} {!model && 'Glovebox doesn’t have the manual of this car. '}
      <a className="quiet" href={link(at(props, { page: 'setup' }))}>
        Change the setup
      </a>
    </p>
  );
}

/** Before anything is logged: what the plan already knows, and what it can't know. */
function Start(props: OfCar) {
  const { model, plan, since, young, mileage } = props.now.care;
  const needs = [
    mileage.last === null && 'the mileage',
    model && model.engines.length > 1 && !plan?.engine && 'the engine',
    young && !since && 'the day it was new',
    'what was done before',
  ].filter((need) => need !== false && need !== null);
  return (
    <section>
      <h2>Tell the plan about your car</h2>
      <p>
        {model ? `It knows the owner’s manual of the ${model.name}.` : 'It goes by common rules, because Glovebox doesn’t have the manual of this car.'} To say when something is due, it needs{' '}
        {listed(needs)}.
      </p>
      <div className="actions">
        <a className="button main" href={link(at(props, { page: 'setup' }))}>
          Set up the plan
        </a>
      </div>
    </section>
  );
}

/** For cars that decide by themselves when a job is due: what each letter and number in the display stands for. */
function WhenAsked(props: OfCar) {
  const { looks, care: { model, items } } = props.now;
  if (!model || !items.some(({ state }) => state === 'when-asked')) return null;
  return (
    <section>
      <h2>When the car asks</h2>
      <p>{model.display.what}</p>
      <ul className="rows care-codes">
        {model.display.codes.map(({ id, name, jobs }) => {
          const own = jobs.flatMap((job) => items.find((item) => item.job.id === job && item.state !== 'off') ?? []);
          return (
            own.length > 0 && (
              <li key={id}>
                <span className="code">{name}</span>
                <ul>
                  {own.map((item) => (
                    <li key={item.job.id}>
                      <a className="quiet" href={link(at(props, { open: { is: 'job', id: item.job.id } }))} {...pointsAt(looks, item.job.places)}>
                        {item.job.name}
                      </a>
                      {item.last && <span className="soft">{lastDoneText(item, props.units)}</span>}
                    </li>
                  ))}
                </ul>
              </li>
            )
          );
        })}
      </ul>
      <div className="actions">
        <a className="button" href={link(at(props, { page: 'new', kind: 'asked' }))}>
          Log what it shows
        </a>
      </div>
    </section>
  );
}

/** Jobs without a date. On a car without anything, the way to the form stands above them already. */
function NotLogged({ items, isBlank, ...shared }: OfCar & { items: CareItem[]; isBlank: boolean }) {
  const { few, list, more } = useFew(items);
  return (
    <section>
      <h2>Not in the log yet</h2>
      {isBlank ? (
        <p>These get their dates from what you tell the plan.</p>
      ) : (
        <>
          <p>Nobody can say when these are due. Fill in what you know about the past, and the plan takes it from there.</p>
          <div className="actions">
            <a className="button" href={link(at(shared, { page: 'setup' }))}>
              Fill in what was done
            </a>
          </div>
        </>
      )}
      <ul className="rows" ref={list}>
        {few.map(({ job, every }) => (
          <li key={job.id}>
            <JobRow {...shared} job={job}>
              {every && everyText(every, shared.units)}
            </JobRow>
          </li>
        ))}
      </ul>
      {more}
    </section>
  );
}

function JobRow({ job, children, ...shared }: OfCar & { job: Job; children?: ReactNode }) {
  return (
    <a className="link-row" href={link(at(shared, { open: { is: 'job', id: job.id } }))} {...pointsAt(shared.now.looks, job.places)}>
      <strong>{job.name}</strong>
      {children && <span className="soft">{children}</span>}
      <Arrow to="right" />
    </a>
  );
}

/** Everything the plan leaves alone: jobs without an interval, and what the owner turned off. */
function More(props: OfCar) {
  const { car, care, entries } = props.now;
  const works = only(entries, 'work');
  const others = otherJobs(car, care);
  const off = care.items.filter(({ state }) => state === 'off');
  const lastOf = ({ id }: Job) => {
    const work = works.find(({ jobs }) => jobs.includes(id));
    return work && `Last done ${formatOn(happenedOn(work))}${work.odometer === undefined ? '' : ` at ${formatDistance(work.odometer, props.units)}`}`;
  };
  return (
    <div className="care-more">
      <p>
        Which oil, which filter, which bulb?{' '}
        <a className="quiet" href={link(at(props, { tab: 'parts' }))}>
          See what fits this car
        </a>
      </p>
      <details>
        <summary>
          <Arrow to="right" />
          More jobs
        </summary>
        <p>They have no fixed interval. Open one to see how to tell that it’s time.</p>
        {JOB_GROUPS.map(([group, name]) => {
          const own = others.filter((job) => job.group === group);
          return (
            own.length > 0 && (
              <section key={group}>
                <h3>{name}</h3>
                <ul className="rows">
                  {own.map((job) => (
                    <li key={job.id}>
                      <JobRow {...props} job={job}>
                        {lastOf(job)}
                      </JobRow>
                    </li>
                  ))}
                </ul>
              </section>
            )
          );
        })}
      </details>
      {off.length > 0 && <TurnedOff {...props} items={off} />}
    </div>
  );
}

function TurnedOff({ items, ...shared }: OfCar & { items: CareItem[] }) {
  function turnOn(event: MouseEvent, { id, name }: Job) {
    const row = event.currentTarget.closest('li');
    const next = (row?.nextElementSibling ?? row?.previousElementSibling)?.querySelector('button') ?? row?.closest('details')?.previousElementSibling?.querySelector('summary');
    keep(shared, `“${name}” is back in the plan.`, planJob(shared.now, id, { off: false }));
    next?.focus();
  }
  return (
    <details>
      <summary>
        <Arrow to="right" />
        {items.length} turned off
      </summary>
      <ul className="rows put-off">
        {items.map(({ job }) => (
          <li key={job.id}>
            <p>
              <a className="care-name" href={link(at(shared, { open: { is: 'job', id: job.id } }))}>
                {job.name}
              </a>
              <button type="button" className="quiet" aria-label={`Turn it on: ${job.name}`} onClick={(event) => turnOn(event, job)}>
                Turn it on
              </button>
            </p>
          </li>
        ))}
      </ul>
    </details>
  );
}
