import { useLayoutEffect, useRef, useState } from 'react';
import { dueText } from '../core/care.ts';
import { findJobs, JOB_GROUPS, jobOf, type Job } from '../core/jobs.ts';
import { lower } from '../core/words.ts';
import type { OfCar } from './actions.ts';
import { mayFocus, SearchField } from './fields.tsx';
import { Check } from './parts.tsx';
import { pointsAt } from './scene.ts';

interface Props extends Pick<OfCar, 'now' | 'units'> {
  label?: string;
  /** Ids from jobs.ts. */
  jobs: readonly string[];
  onJobs: (jobs: string[]) => void;
  /** In the owner's words, for what no job stands for. */
  title: string;
  onTitle: (title: string) => void;
  problem?: string | undefined;
  /** Whether what is due comes up before anything is typed. */
  offers?: boolean;
}

/** Enough to choose from without having to read a page. */
const MOST = 5;

/** What was done: jobs from the list, or something in the owner's own words. */
export function JobField({ label = 'What was done?', now: { looks, care }, units, jobs, onJobs, title, onTitle, problem, offers = true }: Props) {
  const [typed, setTyped] = useState('');
  const [wantsMore, setWantsMore] = useState(false);
  const [wantsAll, setWantsAll] = useState(false);
  const whole = useRef<HTMLFieldSetElement>(null);
  /** Where the keyboard goes on once what it was on is gone. */
  const goOn = useRef('');
  useLayoutEffect(() => {
    if (goOn.current) whole.current?.querySelector<HTMLElement>(goOn.current)?.focus();
    goOn.current = '';
  });

  const isEmpty = jobs.length === 0 && title === '';
  const pick = (take: () => void) => {
    take();
    setTyped('');
    setWantsMore(false);
    setWantsAll(false);
    goOn.current = '.more-fields';
  };
  const drop = (take: () => void) => {
    take();
    goOn.current = jobs.length + Number(title !== '') > 1 ? '.chosen button' : mayFocus() ? 'input' : '';
  };

  const row = (job: Job) => {
    const item = care.items.find((one) => one.job.id === job.id);
    return (
      <li key={job.id}>
        <button type="button" onClick={() => pick(() => onJobs([...jobs, job.id]))} {...pointsAt(looks, job.places)}>
          {job.done}
          {item && item.state !== 'off' && <span className="soft">{dueText(item, care, units)}</span>}
        </button>
      </li>
    );
  };
  const open = findJobs(typed, looks).filter(({ id }) => !jobs.includes(id));
  const text = typed.trim();
  const urgent = care.items.filter(({ job, state }) => state !== 'off' && !jobs.includes(job.id)).map(({ job }) => job);
  const found = text ? open : !offers ? [] : urgent.length > 0 ? urgent : open;

  return (
    <fieldset className="jobs" ref={whole}>
      {!isEmpty && (
        <>
          <legend>{label}</legend>
          <ul className="rows chosen">
            {jobs.map((id) => {
              const name = jobOf(id)?.done ?? id;
              return (
                <li key={id}>
                  <Check />
                  <span>{name}</span>
                  <button type="button" className="quiet" aria-label={`Remove: ${name}`} onClick={() => drop(() => onJobs(jobs.filter((job) => job !== id)))}>
                    Remove
                  </button>
                </li>
              );
            })}
            {title && (
              <li>
                <Check />
                <span>{title}</span>
                <button type="button" className="quiet" aria-label={`Remove: ${title}`} onClick={() => drop(() => onTitle(''))}>
                  Remove
                </button>
              </li>
            )}
          </ul>
        </>
      )}
      {isEmpty || wantsMore ? (
        <SearchField label={isEmpty ? label : 'What else?'} value={typed} onChange={setTyped} placeholder="Oil change, brakes, wipers" problem={problem}>
          {wantsAll && !text ? (
            JOB_GROUPS.map(([group, name]) => {
              const members = open.filter((job) => job.group === group);
              return (
                members.length > 0 && (
                  <div className="found-group" key={group}>
                    <h3>{name}</h3>
                    <ul className="rows found">{members.map(row)}</ul>
                  </div>
                )
              );
            })
          ) : (
            <>
              {(text || found.length > 0) && (
                <ul className="rows found">
                  {found.slice(0, MOST).map(row)}
                  {text && (
                    <li>
                      <button type="button" onClick={() => pick(() => onTitle((title ? `${title}, ${lower(text)}` : text).slice(0, 120)))}>
                        “{text}”<span className="soft">In your own words</span>
                      </button>
                    </li>
                  )}
                </ul>
              )}
              {!text && (
                <button type="button" className="quiet more-fields" onClick={() => setWantsAll(true)}>
                  Show all jobs
                </button>
              )}
            </>
          )}
        </SearchField>
      ) : (
        <button
          type="button"
          className="quiet more-fields"
          onClick={() => {
            setWantsMore(true);
            goOn.current = 'input';
          }}
        >
          Add another job
        </button>
      )}
    </fieldset>
  );
}
