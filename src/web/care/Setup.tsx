import { useEffect, useMemo, useState } from 'react';
import { NOT_A_MILEAGE } from '../../core/format.ts';
import type { Model } from '../../core/models/index.ts';
import { onTop } from '../../core/versions.ts';
import { at, keep, type OfCar } from '../actions.ts';
import { CarView } from '../CarView.tsx';
import { Choice, FormPage, MileageField, typedKm, useDraft, useProblems } from '../fields.tsx';
import { leaveForm } from '../route.ts';
import { pointsAt } from '../scene.ts';
import { answersOf, earliestYear, foresee, isNews, readAnswers, wrongWith, type Answers } from './answers.ts';
import { DoneBefore } from './DoneBefore.tsx';
import { PastDay } from './PastDay.tsx';
import './setup.css';
import { marksOf } from './VisitRow.tsx';

/** What the care plan has to know about the car. Any of it can stay open and be told another day. */
export function Setup(props: OfCar) {
  const { now, units } = props;
  const { model, today, young, plan: planNow } = now.care;
  const [planThen] = useState(planNow);
  const [answers, change] = useDraft(() => answersOf(now));
  const { engine, since, mileage, use, past } = answers;
  const { problems, refuse } = useProblems<string>();
  const [open, setOpen] = useState<string | null>(null);

  const settled = useSettled(mileage);
  const read = (answers: Answers) => readAnswers(answers, (text) => typedKm(text, units));
  const foreseen = useMemo(() => foresee(now, read({ engine, since, mileage: settled, use, past })), [now, engine, since, settled, use, past, units]);
  const opened = foreseen.gaps.find(({ job }) => job.id === open);

  const leave = () => leaveForm(at(props, { tab: 'care' }));
  function save() {
    const known = read(answers);
    const final = foresee(now, known);
    const wrong = Object.entries(known.past).flatMap(([job, memory]) => (memory !== 'unknown' && wrongWith(memory, final) ? job : []));
    if (refuse({ mileage: known.mileage === null && NOT_A_MILEAGE, ...Object.fromEntries(wrong.map((job) => [job, 'wrong'])) })) return setOpen(wrong[0] ?? open);
    const { added } = final;
    // What Claude has changed while this page was open stays.
    const plan = planNow ? onTop(planNow, { before: planThen, after: final.plan }) : final.plan;
    const news = [...(isNews(now, plan) ? [plan] : []), ...added];
    const logged = added.filter(({ kind }) => kind === 'work').length;
    if (news.length > 0 && !keep(props, logged === 0 ? 'Saved the setup.' : `Saved the setup and logged ${logged === 1 ? 'one job' : `${logged} jobs`}.`, ...news)) return;
    leave();
  }

  const day = { value: since, onChange: (next: string) => change({ since: next }), today, from: earliestYear(now.care, now.car) };
  return (
    <>
      <CarView {...props} marks={opened ? marksOf([opened], now.looks) : []} />
      <FormPage title="Set up the care plan" lead="Leave out what you don’t know. You can come back to it." save="Save the setup" onSave={save} onCancel={leave}>
        {model && model.engines.length > 1 && <Engines {...props} model={model} engine={engine} onEngine={(next) => change({ engine: next })} />}
        {young ? (
          <PastDay {...day} label="When was it bought new?" hint="Its first service counts from that day." />
        ) : (
          <PastDay {...day} label="On the road since" hint="When it was new, not when you got it." />
        )}
        <MileageField label="Mileage today" mileage={now.care.mileage} units={units} on={today} value={mileage} onChange={(next) => change({ mileage: next })} problem={problems.mileage} />
        <Choice
          label="How is it used?"
          options={[['normal', 'Normal'], ['hard', 'Hard']]}
          value={use ?? 'normal'}
          onChange={(next) => change({ use: next })}
          hint={`Hard means ${model?.hard ?? 'many short trips, towing, dusty roads, mountains or heavy city traffic'}.`}
        />
        <section className="setup-before">
          <h2>What was done before?</h2>
          <DoneBefore {...props} past={past} onPast={(next) => change({ past: next })} foreseen={foreseen} open={open} onOpen={setOpen} refused={Object.keys(problems)} />
        </section>
      </FormPage>
    </>
  );
}

function Engines({ now, model, engine, onEngine }: OfCar & { model: Model; engine: string; onEngine: (engine: string) => void }) {
  const choices = [...model.engines, { id: '', name: 'I don’t know yet', tell: '' }];
  return (
    <fieldset className="setup-engines" {...pointsAt(now.looks, ['engine'])}>
      <legend>Which engine does it have?</legend>
      {choices.map(({ id, name, tell }) => (
        <label key={id}>
          <input type="radio" name="engine" checked={engine === id} onChange={() => onEngine(id)} />
          <span>
            {name}
            {tell && <span className="soft">{tell}</span>}
          </span>
        </label>
      ))}
      {model.engines.some(({ tell }) => tell.includes('VIN')) && <p className="soft">The VIN is at the bottom of the windshield, on the driver’s side.</p>}
    </fieldset>
  );
}

/** A text once nobody types anymore, so that what depends on it doesn't flicker with every key. */
function useSettled(text: string): string {
  const [settled, settle] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => settle(text), 400);
    return () => clearTimeout(timer);
  }, [text]);
  return settled;
}
