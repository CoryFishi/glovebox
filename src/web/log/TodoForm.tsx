import { distanceUnit, fromKm, NOT_A_MILEAGE } from '../../core/format.ts';
import { JOB_GROUPS, jobOf, jobsFor } from '../../core/jobs.ts';
import type { Todo } from '../../core/records.ts';
import { keep } from '../actions.ts';
import { CarView } from '../CarView.tsx';
import { DayField, Field, isNoDay, kmText, mayFocus, More, NumberField, TextField, Tick, useDraft } from '../fields.tsx';
import { given, written } from './changes.ts';
import { EntryForm, kmFrom, leaveEntry, type FormOf } from './EntryForm.tsx';
import { useFromPaper } from './from-paper.tsx';
import { useRefusal } from './refusal.ts';
import { marksFor } from './work-draft.ts';

/** Something to do later, on a day, at a mileage or whenever there is time. */
export function TodoForm({ entry, about = {}, ...shared }: FormOf<Todo>) {
  const { now, units } = shared;
  const { looks, care } = now;
  const from = useFromPaper({ ...shared, entry, about });
  const [draft, change] = useDraft(() => {
    const job = entry ? entry.job : about.jobs?.find((id) => jobOf(id));
    return {
      text: entry?.text ?? about.text ?? (job && jobOf(job)?.name) ?? '',
      job: job ?? '',
      byDay: entry?.due?.on !== undefined,
      on: entry?.due?.on ?? '',
      byMileage: entry?.due?.odometer !== undefined,
      mileage: kmText(entry?.due?.odometer, units),
      isDone: entry?.done !== undefined,
    };
  });
  const { text, job, byDay, on, byMileage, mileage, isDone } = draft;
  const { problems, refuse } = useRefusal({ text, on, mileage });

  function save() {
    const km = byMileage ? kmFrom(mileage, entry?.due?.odometer, units) : undefined;
    const isRefused = refuse({
      text: text.trim() === '' && 'Type what to remind you of.',
      on: byDay && isNoDay(on) && 'Pick a day, or untick it.',
      mileage: km === null ? NOT_A_MILEAGE : byMileage && km === undefined && 'Type a mileage, or untick it.',
    });
    if (isRefused) return;
    const due = given({ on: byDay ? on : '', odometer: km ?? undefined });
    const todo = written('to-do', now, entry, {
      text: text.trim(),
      ...given({ job, done: isDone ? (entry?.done ?? care.today) : undefined }),
      ...(Object.keys(due).length > 0 && { due }),
      ...(!entry && from?.names),
    });
    if (!keep(shared, entry ? 'Saved the changes.' : 'Saved the reminder.', todo, ...(from?.settled() ?? []))) return;
    leaveEntry(shared);
  }

  // Far enough ahead to show what is meant.
  const example = care.mileage.now === null ? '120,000' : (Math.ceil((fromKm(care.mileage.now, units) + 1000) / 1000) * 1000).toLocaleString('en-US');
  return (
    <>
      <CarView {...shared} marks={marksFor(looks, job ? [job] : [])} receipt={from ?? undefined} />
      <EntryForm {...shared} kind="to-do" entry={entry} from={from} onSave={save}>
        <TextField label="What should be done?" value={text} onChange={(next) => change({ text: next })} placeholder="Buy new wiper blades" most={500} lines={2} autoFocus={mayFocus()} problem={problems.text} />
        <fieldset className="log-ticks">
          <legend>When is it due?</legend>
          <Tick checked={byDay} onChange={(next) => change({ byDay: next })}>
            On a day
          </Tick>
          {byDay && (
            <div className="log-under">
              <DayField label="Which day?" value={on} onChange={(next) => change({ on: next })} today={care.today} future problem={problems.on} />
            </div>
          )}
          <Tick checked={byMileage} onChange={(next) => change({ byMileage: next })}>
            At a mileage
          </Tick>
          {byMileage && (
            <div className="log-under">
              <NumberField label="Which mileage?" unit={distanceUnit(units)} value={mileage} onChange={(next) => change({ mileage: next })} placeholder={example} problem={problems.mileage} />
            </div>
          )}
          <p className="soft">{byDay && byMileage ? 'Whichever comes first.' : !byDay && !byMileage && 'Without either, it stays on your list until it’s done.'}</p>
        </fieldset>
        <More label="Link it to a job" open={job !== ''}>
          <Field label="Which job is it about?" hint="When you log that job, you can tick this off along with it.">
            {(given) => (
              <select {...given} value={job} onChange={({ target }) => change({ job: target.value })}>
                <option value="">No job</option>
                {JOB_GROUPS.map(([group, name]) => (
                  <optgroup key={group} label={name}>
                    {jobsFor(looks)
                      .filter((one) => one.group === group)
                      .map((one) => (
                        <option key={one.id} value={one.id}>
                          {one.name}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            )}
          </Field>
        </More>
        {entry && (
          <Tick checked={isDone} onChange={(next) => change({ isDone: next })}>
            It’s done
          </Tick>
        )}
      </EntryForm>
    </>
  );
}
