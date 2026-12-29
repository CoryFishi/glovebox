import { formatDistance, formatEconomy, formatMoney, fromLiters, NOT_A_MILEAGE, toLiters, volumeUnit, type Units } from '../../core/format.ts';
import { economyOf, type Economy as Said } from '../../core/fuel.ts';
import { entryText } from '../../core/logbook.ts';
import { firstYear } from '../../core/name.ts';
import { freeMoment, newEntry, type Entry, type Fuel } from '../../core/records.ts';
import { keep } from '../actions.ts';
import { CarView } from '../CarView.tsx';
import { costText, currencyOf, DayField, isNoDay, kmText, MileageField, MoneyField, More, NumberField, TextField, Tick, typedMoney, useDraft } from '../fields.tsx';
import { typedNumber } from '../numbers.ts';
import { given, written } from './changes.ts';
import { EntryForm, kmFrom, leaveEntry, mileageWithout, type FormOf } from './EntryForm.tsx';
import { ReadHere, useFromPaper } from './from-paper.tsx';
import { Economy } from './FuelChart.tsx';
import { amountIn } from './meant.ts';
import { useRefusal } from './refusal.ts';

/** In liters. More than any car's tank holds, and most trucks'. */
const A_LOT = 150;

/** A fill-up. Often typed with one hand next to the pump, so what matters comes first. */
export function FuelForm({ entry, about = {}, ...shared }: FormOf<Fuel>) {
  const { now, units } = shared;
  const { entries, care, car } = now;
  const from = useFromPaper({ ...shared, entry, about });
  const [draft, change] = useDraft(() => {
    const read = entry ? null : from?.visit;
    const liters = entry?.liters ?? read?.liters?.value;
    return {
      volume: liters === undefined ? startOf(about.text, units) : volumeText(liters, units),
      mileage: kmText(entry?.odometer ?? read?.odometer?.value, units),
      full: entry?.full ?? true,
      cost: costText((entry?.cost ?? read?.cost?.value)?.amount),
      on: entry?.on ?? (read ? (read.on?.value ?? '') : care.today),
      text: entry?.text ?? read?.shop?.value ?? '',
    };
  });
  const { problems, refuse } = useRefusal(draft);
  const currency = entry?.cost?.currency ?? from?.visit?.cost?.value.currency ?? currencyOf(entries);

  // What nobody touched stays exactly what it was, because its field shows it rounded.
  const isSame = entry && draft.volume === volumeText(entry.liters, units);
  const typed = typedNumber(draft.volume);
  const liters = isSame ? entry.liters : typed ? toLiters(typed, units) : null;
  const km = kmFrom(draft.mileage, entry?.odometer, units);
  const cost = typedMoney(draft.cost, currency);
  const others = entry ? entries.filter(({ id }) => id !== entry.id) : entries;

  function save() {
    const isRefused = refuse({
      volume: !liters && (draft.volume.trim() ? 'Type the amount as a number, such as 12.4.' : 'Type how much went in.'),
      mileage: km === null && NOT_A_MILEAGE,
      cost: cost === null && 'Type the cost as a number, such as 42.10.',
      on: isNoDay(draft.on) && 'Pick the day you filled up.',
    });
    if (isRefused || !liters) return;
    const fuel = written('fuel', now, entry, { on: draft.on, liters, full: draft.full, ...given({ odometer: km ?? undefined, cost: cost ?? undefined, text: draft.text }), ...(!entry && from?.names) });
    if (!keep(shared, entry ? 'Saved the changes.' : `${entryText(fuel, units, null)}.`, fuel, ...(from?.settled() ?? []))) return;
    leaveEntry(shared);
  }

  const each = cost && liters && draft.volume.trim() !== '' ? Math.round((cost.amount / fromLiters(liters, units)) * 1000) / 1000 : NaN;
  const perUnit = Number.isFinite(each) ? formatMoney({ amount: each, currency }) : null;
  return (
    <>
      <CarView {...shared} receipt={from ?? undefined} />
      <EntryForm {...shared} kind="fuel" entry={entry} from={from} onSave={save}>
        <div className="beside">
          <ReadHere from={from} field="liters">
            <NumberField
              label="How much?"
              unit={volumeUnit(units)}
              value={draft.volume}
              onChange={(volume) => change({ volume })}
              hint={liters !== null && liters > A_LOT && 'That’s a lot for one tank. Is the number right?'}
              problem={problems.volume}
              // Whoever logs fuel wants to type this, so a phone may bring up its number keys at once.
              autoFocus={!entry}
            />
          </ReadHere>
          <ReadHere from={from} field="odometer">
            <MileageField mileage={mileageWithout(entry, now)} units={units} on={draft.on || care.today} value={draft.mileage} onChange={(mileage) => change({ mileage })} problem={problems.mileage} />
          </ReadHere>
        </div>
        <Tick checked={draft.full} onChange={(full) => change({ full })}>
          Filled it up
        </Tick>
        <div className="log-economy" aria-live="polite">
          <Told entries={others} fill={{ car: car.id, on: draft.on || care.today, liters, full: draft.full, km }} units={units} />
        </div>
        <div className="beside">
          <ReadHere from={from} field="cost">
            <MoneyField label="Total cost" value={draft.cost} onChange={(next) => change({ cost: next })} currency={currency} hint={perUnit && `${perUnit} a ${units === 'us' ? 'gallon' : 'liter'}`} problem={problems.cost} />
          </ReadHere>
          <ReadHere from={from} field="on">
            <DayField label="When?" value={draft.on} onChange={(on) => change({ on })} today={care.today} since={firstYear(car.name)} problem={problems.on} />
          </ReadHere>
        </div>
        <More label="Add a note" open={draft.text !== ''}>
          <TextField label="Note" value={draft.text} onChange={(text) => change({ text })} most={500} lines={2} />
        </More>
      </EntryForm>
    </>
  );
}

interface ToldProps {
  /** Without the one in the form. */
  entries: readonly Entry[];
  fill: Pick<Fuel, 'car' | 'on' | 'full'> & { liters: number | null; km: number | null | undefined };
  units: Units;
}

/** What the fill-up says about the fuel economy, or why it can't be told yet. */
function Told({ entries, fill: { car, km, liters, ...fill }, units }: ToldProps) {
  if (!fill.full) return <p className="soft">The fuel economy goes from one full tank to the next. The next full one counts this fuel too.</p>;
  const economy = liters && km ? economyOf(entries, { ...newEntry('fuel', car, { ...fill, liters, by: 'owner' }, freeMoment(entries, 'fuel', car)), odometer: km }) : null;
  // Too low is also every mileage that is still being typed, and its field asks about it anyway.
  if (!economy || economy.is === 'backwards') return <p className="soft">With the amount and the mileage, you see the fuel economy here.</p>;
  if (economy.is !== 'told') return <p className="soft">{whyNot(economy, units)}</p>;
  const { leg, before, isFar } = economy;
  const usual = before !== null && formatEconomy(before, units);
  return (
    <>
      <p className="log-readout">
        <Economy use={leg.use} units={units} />
        <span className="soft">over {formatDistance(leg.km, units)}</span>
      </p>
      {usual && <p className="soft">{isFar ? `That’s far from the ${usual} before. Is a number wrong, or a fill-up missing from the log?` : `The average before was ${usual}.`}</p>}
    </>
  );
}

function whyNot(economy: Exclude<Said, { is: 'told' | 'backwards' }>, units: Units): string {
  switch (economy.is) {
    case 'first':
      return 'This is the first full tank in the log. The next one will tell the fuel economy.';
    case 'short':
      return `Only ${formatDistance(economy.km, units)} since the last full tank. That’s too short to tell the fuel economy.`;
    case 'odd':
      return `That would be ${formatEconomy(economy.use, units)}, so a number is wrong or a fill-up is missing from the log.`;
    case 'not-full':
      return '';
  }
}

/** Not more digits than a pump shows. */
const volumeText = (liters: number, units: Units) => String(Math.round(fromLiters(liters, units) * 1000) / 1000);

/** What was typed into "Log something", such as '42 gallons'. */
function startOf(text: string | undefined, units: Units): string {
  const amount = text ? amountIn(text, units) : null;
  return amount?.kind === 'fuel' ? amount.typed : '';
}
