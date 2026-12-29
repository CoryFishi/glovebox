import { useState } from 'react';
import { isNewSince, type CareItem } from '../../core/care.ts';
import { formatOn } from '../../core/days.ts';
import { historyOf } from '../../core/finder/last.ts';
import { noneFor } from '../../core/finder/takes.ts';
import { formatDistance } from '../../core/format.ts';
import type { Job } from '../../core/jobs.ts';
import { lower } from '../../core/words.ts';
import { at, bringBack, putOff, type OfCar } from '../actions.ts';
import { CarView } from '../CarView.tsx';
import { Fitting } from '../finder/Fitting.tsx';
import { Arrow, Whole } from '../parts.tsx';
import { link } from '../route.ts';
import { lit, partsAt, pointsAt, together } from '../scene.ts';
import { Ask } from '../wrong/Around.tsx';
import { Gauge } from './Gauge.tsx';
import { HowTo, Signs } from './HowTo.tsx';
import './job.css';
import { JobHistory } from './JobHistory.tsx';
import { JobPlan } from './JobPlan.tsx';
import { endText, groupsOf, leftText, passedOf, type Visit } from './visits.ts';

export interface OfJob extends OfCar {
  job: Job;
  /** What the plan says about it. `null` if it has no plan. */
  item: CareItem | null;
}

/** One job, for somebody who stands in the garage with the phone in one hand. */
export function JobPage({ job, ...shared }: OfCar & { job: Job }) {
  const { looks, care } = shared.now;
  const item = care.items.find((one) => one.job.id === job.id) ?? null;
  /** The step the camera went to. */
  const [step, setStep] = useState<number | null>(null);
  const place = step === null ? null : job.steps[step]?.place;

  const own = lit(looks, job.places);
  const focus = partsAt(looks, place) ?? (own.length > 0 ? own.flatMap(({ parts }) => parts) : null);
  const { now, catchUp, soon, later } = groupsOf(care);
  const visit = [...now, ...catchUp, ...soon, ...later].find(({ items }) => items.length > 1 && items.some((one) => one.job.id === job.id));

  const about = { ...shared, job, item };
  const car = <CarView {...shared} marks={together([...lit(looks, [place]), ...own])} focus={focus} />;
  const title = (
    <h1 tabIndex={-1}>
      <Whole>{job.name}</Whole>
    </h1>
  );
  const none = item ? null : noneFor(job.id, shared.now);
  if (none) {
    return (
      <>
        {car}
        {title}
        <p className="lead">{job.why}</p>
        <Fitting {...shared} {...none} history={historyOf(none.supply, shared.now)} />
        <JobHistory {...shared} job={job} />
      </>
    );
  }
  return (
    <>
      {car}
      {title}
      <Due {...about} visit={visit} />
      <p className="lead">{job.why}</p>
      <Actions {...about} />
      {visit?.items[0]?.job.id === job.id && <Others {...shared} visit={visit} />}
      {!item && <Signs signs={job.signs} />}
      <HowTo {...about} step={step} onStep={setStep} />
      <Ask {...shared} question={(car) => `Is it time to ${lower(job.name)} on ${car}, and how is it done?`}>
        Not sure about something?
      </Ask>
      {item && <Signs signs={job.signs} />}
      <JobPlan {...about} />
      <JobHistory {...shared} job={job} />
    </>
  );
}

function Due({ item, visit, ...shared }: OfJob & { visit: Visit | undefined }) {
  const { units, now: { care } } = shared;
  if (!item) return <p className="verdict">When it needs it</p>;
  const { last, fromNew } = item;
  const passed = passedOf(item, care);
  const end = endText(item, care, units);
  const from = last ? lastLines(item, units) : fromNew && passed !== null && care.since ? [care.plan?.since ? formatOn(care.since) : care.since.slice(0, 4)] : null;
  return (
    <div className="job-due">
      <p className="verdict">{leftText(item, care, units)}</p>
      {passed !== null && <Gauge large passed={passed} />}
      {from && (
        <dl className="job-ends">
          <div>
            <dt>{last && !isNewSince(item) ? 'Last done' : 'New'}</dt>
            <Lines lines={from} />
          </div>
          {end && (
            <div>
              <dt>Due</dt>
              <Lines lines={end.split(', ')} />
            </div>
          )}
        </dl>
      )}
      <Because {...shared} item={item} visit={visit} />
    </div>
  );
}

const lastLines = ({ last }: CareItem, units: OfCar['units']): string[] =>
  last ? [formatOn(last.on), ...(last.work.odometer === undefined ? [] : [`at ${formatDistance(last.work.odometer, units)}`])] : [];

const Lines = ({ lines }: { lines: string[] }) => (
  <dd>
    {lines.map((line, index) => (
      <span key={line}>
        {line}
        {index < lines.length - 1 && ' '}
      </span>
    ))}
  </dd>
);

/** What the state doesn't say by itself. */
function Because({ item, visit, ...shared }: Omit<OfJob, 'item'> & { item: CareItem; visit: Visit | undefined }) {
  const { state, unknown, fromNew } = item;
  const main = visit?.items[0];
  if (state === 'off') return <p>It’s out of the plan, because you said that this car doesn’t need it.</p>;
  if (state === 'when-asked') return <p>The car works out by itself when it’s time.</p>;
  if (state === 'no-record') {
    return (
      <p>
        Nobody can say if it’s due.{' '}
        <a className="quiet" href={link(at(shared, { page: 'setup' }))}>
          Fill in when it was last done
        </a>
      </p>
    );
  }
  if (unknown) return <p>{shared.now.care.plan?.jobs?.[item.job.id]?.unknown ? 'Nobody knows when it was last done, so it counts as due.' : 'Log it once, and the plan knows when it’s time again.'}</p>;
  if (main && main.job.id !== item.job.id) {
    return (
      <p>
        Best done in one visit with the{' '}
        <a className="quiet" href={link(at(shared, { open: { is: 'job', id: main.job.id } }))}>
          {lower(main.job.short)}
        </a>
        .
      </p>
    );
  }
  return fromNew ? <p className="soft">Nothing is logged yet, so it counts from new.</p> : null;
}

function Actions({ job, item, ...shared }: OfJob) {
  const { suggestions, later, care } = shared.now;
  const isOff = item?.state === 'off';
  const isAbout = ({ about }: (typeof suggestions)[number]) => !isOff && (about.is === 'service' ? about.service.items[0]?.job.id === job.id : about.is === 'job' && about.job === job.id);
  const suggested = suggestions.find(isAbout);
  const waiting = suggested ? undefined : later.find(isAbout);
  const until = waiting && care.plan?.later?.[waiting.id]?.on;
  return (
    <div className="job-actions">
      <div className="actions">
        <a className="button main" href={link(at(shared, { page: 'new', kind: 'work', about: { jobs: [job.id] } }))}>
          Log it as done
        </a>
        {(suggested ?? waiting) && (
          <button type="button" className="quiet" onClick={() => (suggested ? putOff(shared, suggested) : waiting && bringBack(shared, waiting))}>
            {suggested ? 'Remind me later' : 'Bring it back'}
          </button>
        )}
      </div>
      {waiting && <p className="soft">Put off{until && ` until ${formatOn(until)}`}.</p>}
    </div>
  );
}

/** What is done along with it. */
function Others({ visit: { items }, ...shared }: OfCar & { visit: Visit }) {
  const others = items.slice(1);
  return (
    <details className="job-visit">
      <summary>
        <Arrow to="right" />
        {others.length === 1 ? 'One more job belongs to this visit' : `${others.length} more jobs belong to this visit`}
      </summary>
      <ul className="rows">
        {others.map(({ job }) => (
          <li key={job.id}>
            <a className="link-row" href={link(at(shared, { open: { is: 'job', id: job.id } }))} {...pointsAt(shared.now.looks, job.places)}>
              <strong>{job.name}</strong>
              <Arrow to="right" />
            </a>
          </li>
        ))}
      </ul>
      <div className="actions">
        <a className="button" href={link(at(shared, { page: 'new', kind: 'work', about: { jobs: items.map(({ job }) => job.id) } }))}>
          Log all {items.length} as done
        </a>
      </div>
    </details>
  );
}
