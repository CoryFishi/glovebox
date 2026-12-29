import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { everyText, sourceText, type Care, type CareItem } from '../../core/care.ts';
import { distanceUnit, fromKm, parseNumber, toKm, type Units } from '../../core/format.ts';
import type { Every } from '../../core/records.ts';
import { lower, unbroken } from '../../core/words.ts';
import { keep, planJob } from '../actions.ts';
import { mayFocus, NumberField, useProblems } from '../fields.tsx';
import type { OfJob } from './JobPage.tsx';
import { rhythmText, usualOf } from './visits.ts';

/** How often the plan wants it, and the owner's own word on that. */
export function JobPlan({ job, item, ...shared }: OfJob) {
  const { now } = shared;
  const [isOpen, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const isOff = item?.state === 'off';

  function close() {
    flushSync(() => setOpen(false));
    opener.current?.focus();
  }
  function change(every: Every | undefined) {
    keep(shared, every ? 'Saved the interval.' : 'Back to the usual interval.', planJob(now, job.id, { every }));
    close();
  }
  function toggle() {
    keep(shared, isOff ? `“${job.name}” is back in the plan.` : `“${job.name}” is out of the plan.`, planJob(now, job.id, { off: !isOff }));
  }
  return (
    <section>
      <h2>In the plan</h2>
      <Rhythm {...shared} job={job} item={item} />
      {isOpen ? (
        <Interval {...shared} job={job} item={item} onSave={change} onCancel={close} />
      ) : (
        <div className="actions">
          {!isOff && (
            <button type="button" className="button" ref={opener} onClick={() => setOpen(true)}>
              {item?.every ? 'Change the interval' : 'Set an interval'}
            </button>
          )}
          {item && (
            <button type="button" className={isOff ? 'button' : 'quiet'} onClick={toggle}>
              {isOff ? 'Turn it on again' : 'This car doesn’t need it'}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function Rhythm({ item, ...shared }: OfJob) {
  const { units, now: { care } } = shared;
  if (!item) return <p>It has no fixed interval. If you want to be reminded, set one.</p>;
  const { line, from, every } = item;
  const usual = usualOf(item, care);
  const isOwn = from === 'owner';
  const text = isOwn ? every && everyText(every, units) : rhythmText(item, every, care, units);
  const before = isOwn && rhythmText(item, usual, care, units);
  const source = sourceText(item);
  const notes = [isOwn ? before && `Without your change, it’s ${lower(before)}.` : hardText(item, care, units), line?.note].filter(Boolean);
  return (
    <div className="job-rhythm">
      <p>{text ? unbroken(text) : 'No fixed interval'}</p>
      <p className="soft">
        {from === 'manual' && care.model ? (
          <a className="quiet" href={care.model.manual.url} target="_blank" rel="noreferrer">
            {source}
          </a>
        ) : (
          source
        )}
      </p>
      {notes.length > 0 && <p>{unbroken(notes.join(' '))}</p>}
    </div>
  );
}

/** What a harder or an easier life would change about it. */
function hardText({ line }: CareItem, { plan }: Care, units: Units): string | null {
  if (!line?.hard) return null;
  const normal = line.every && lower(everyText(line.every, units));
  if (plan?.use === 'hard') return `This is for hard use. With normal use, ${normal ? `it’s ${normal}` : 'only the car decides'}.`;
  return `With hard use, it’s ${normal ? '' : 'at least '}${lower(everyText(line.hard, units))}.`;
}

interface IntervalProps extends OfJob {
  /** Without one, the plan goes by the manual again. */
  onSave: (every: Every | undefined) => void;
  onCancel: () => void;
}

/** Longer than any car lasts, so it must be a slip of the keys. */
const MOST = { km: 1_000_000, months: 600 };

function Interval({ item, units, onSave, onCancel }: IntervalProps) {
  const [distance, setDistance] = useState(item?.every?.km ? String(fromKm(item.every.km, units)) : '');
  const [months, setMonths] = useState(item?.every?.months ? String(item.every.months) : '');
  const { problems, refuse } = useProblems<'distance' | 'months'>();
  const unit = distanceUnit(units);

  function save(event: FormEvent) {
    event.preventDefault();
    const [far, long] = [distance, months].map((text) => (text.trim() === '' ? undefined : parseNumber(text, true)));
    const km = far && toKm(far, units);
    const isWrong = (value: number | null | undefined, most: number) => value === null || value === 0 || (value !== undefined && value > most);
    const isEmpty = far === undefined && long === undefined;
    const wrong = refuse({
      distance: isEmpty ? `Type ${unit === 'mi' ? 'miles' : 'kilometers'}, months or both.` : isWrong(km, MOST.km) && `Type it in ${unit === 'mi' ? 'miles, such as 5,000' : 'kilometers, such as 10,000'}.`,
      months: isWrong(long, MOST.months) && 'Type it in months, such as 12.',
    });
    if (!wrong) onSave({ ...(km && { km }), ...(long && { months: long }) });
  }
  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Escape') return;
    // Otherwise it would leave the page.
    event.preventDefault();
    onCancel();
  }
  return (
    <form className="form" onSubmit={save} onKeyDown={onKeyDown} noValidate>
      <div className="beside">
        <NumberField label="Distance" unit={unit} value={distance} onChange={setDistance} problem={problems.distance} autoFocus={mayFocus()} />
        <NumberField label="Time" unit="months" value={months} onChange={setMonths} problem={problems.months} />
      </div>
      <p className="soft">Whichever comes first. Leave one empty if only the other counts.</p>
      <div className="actions">
        <button type="submit" className="button main">
          Save the interval
        </button>
        <button type="button" className="button" onClick={onCancel}>
          Cancel
        </button>
        {item?.from === 'owner' && (
          <button type="button" className="quiet" onClick={() => onSave(undefined)}>
            {item.line?.page ? 'Back to the manual’s' : item.line || item.job.every ? 'Back to the usual one' : 'Remove the interval'}
          </button>
        )}
      </div>
    </form>
  );
}
