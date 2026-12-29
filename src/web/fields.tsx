import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { formatOn } from '../core/days.ts';
import { currencyFor, distanceUnit, formatDistance, formatMoney, fromKm, toKm, type Units } from '../core/format.ts';
import { contradicts, kmOn, type MileageNow } from '../core/mileage.ts';
import type { Entry, Money } from '../core/records.ts';
import './forms.css';
import { typedNumber } from './numbers.ts';
import { cameBack } from './route.ts';

/** What every form about a car is made of. */

/** What was filled in on each page of this visit. */
const drafts = new Map<string, object>();

/** The state of a form: `const [draft, change] = useDraft(() => ({ on: today, mileage: '' }))`. Whoever leaves by accident and goes back finds it as it was. */
export function useDraft<T extends object>(begin: () => T): [draft: T, change: (changes: Partial<T>) => void] {
  const [address] = useState(() => location.hash);
  const [draft, setDraft] = useState(() => (cameBack() ? (drafts.get(address) as T | undefined) : undefined) ?? begin());
  useEffect(() => void drafts.set(address, draft), [address, draft]);
  return [draft, (changes) => setDraft((last) => ({ ...last, ...changes }))];
}

/** Whether a field may take the focus by itself. On a phone that would bring up the keyboard and hide half of the page. */
export const mayFocus = (): boolean => matchMedia('(hover: hover)').matches;

interface PageProps {
  title: string;
  /** One sentence below the title, if the form needs one. */
  lead?: ReactNode;
  save?: string;
  onSave: () => void;
  onCancel?: (() => void) | undefined;
  /** More to do with it, such as "Delete". Stands at the end of the row of buttons. */
  extra?: ReactNode;
  children: ReactNode;
}

/** A page that is one form. Its buttons stay in reach while the fields scroll by. */
export function FormPage({ title, lead, save = 'Save', onSave, onCancel, extra, children }: PageProps) {
  function submit(event: FormEvent) {
    event.preventDefault();
    onSave();
  }
  const onKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) event.currentTarget.requestSubmit();
  };
  return (
    <section className="page">
      <h1 tabIndex={-1}>{title}</h1>
      {lead && <p className="lead">{lead}</p>}
      <form className="form" onSubmit={submit} onKeyDown={onKeyDown} noValidate>
        {children}
        <div className="actions">
          <button type="submit" className="button main">
            {save}
          </button>
          {onCancel && (
            <button type="button" className="button" onClick={onCancel}>
              Cancel
            </button>
          )}
          {extra}
        </div>
      </form>
    </section>
  );
}

/**
 * What is wrong with a form, by field. `refuse` shows it and takes its reader to the first of these fields, and gives
 * back whether there was anything: `if (refuse({ volume: 'Type how much went in.' })) return;`
 */
export function useProblems<F extends string>() {
  const [{ problems, round }, set] = useState<{ problems: Partial<Record<F, string>>; round: number }>({ problems: {}, round: 0 });
  useLayoutEffect(() => {
    if (round > 0) document.querySelector<HTMLElement>('.form [aria-invalid="true"]')?.focus();
  }, [round]);
  const refuse = (found: Partial<Record<F, string | false | null | undefined>>): boolean => {
    const real = Object.fromEntries(Object.entries(found).filter(([, text]) => text)) as Partial<Record<F, string>>;
    set({ problems: real, round: round + 1 });
    return Object.keys(real).length > 0;
  };
  return { problems, refuse };
}

interface Given {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}

interface FieldProps {
  label: string;
  /** Below the field. */
  hint?: ReactNode;
  /** Why it can't be saved like this. Takes the place of the hint. */
  problem?: string | undefined;
  /** Gets what ties the control to its label. */
  children: (given: Given) => ReactNode;
}

export function Field({ label, hint, problem, children }: FieldProps) {
  const id = useId();
  const about = problem || hint ? `${id}about` : undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children({ id, ...(about && { 'aria-describedby': about }), ...(problem && { 'aria-invalid': true }) })}
      {problem ? (
        <p id={about} className="problem" role="alert">
          {problem}
        </p>
      ) : (
        hint && (
          <p id={about} className="soft">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

type Common = Pick<FieldProps, 'label' | 'hint' | 'problem'>;

interface TextProps extends Common {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** How many letters its record can hold. */
  most: number;
  /** More than one makes room for a longer text, and it grows with what is written. */
  lines?: number;
  /** Common answers, for the browser to offer. Anything else can be typed as well. */
  suggestions?: readonly string[];
  autoFocus?: boolean;
}

export function TextField({ value, onChange, placeholder, most, lines = 1, suggestions, autoFocus, ...field }: TextProps) {
  const list = useId();
  const shared = { value, placeholder, maxLength: most, autoFocus, onChange: ({ target }: { target: { value: string } }) => onChange(target.value) };
  // The browser cuts off the rest of a longer text without a word.
  const full = value.length >= most && { hint: `No more than ${most.toLocaleString('en-US')} letters fit here.` };
  return (
    <Field {...field} {...full}>
      {(given) =>
        lines > 1 ? (
          <textarea rows={lines} {...shared} {...given} />
        ) : (
          <>
            <input autoComplete="off" list={suggestions && list} {...shared} {...given} />
            {suggestions && (
              <datalist id={list}>
                {suggestions.map((one) => (
                  <option key={one} value={one} />
                ))}
              </datalist>
            )}
          </>
        )
      }
    </Field>
  );
}

interface SearchProps extends Common {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  /** What was found, as buttons or links. */
  children: ReactNode;
}

/** A search field and what it finds. The arrow keys go through it, and Enter goes to the best one. */
export function SearchField({ value, onChange, placeholder, autoFocus, children, ...field }: SearchProps) {
  const whole = useRef<HTMLDivElement>(null);
  function move(event: KeyboardEvent) {
    const stops = [...(whole.current?.querySelectorAll<HTMLElement>('input, a, button') ?? [])];
    const current = stops.indexOf(document.activeElement as HTMLElement);
    const isEnter = event.key === 'Enter' && current === 0 && value.trim() !== '' && !event.ctrlKey && !event.metaKey;
    const next = stops[current + (event.key === 'ArrowUp' ? -1 : 1)];
    if (!isEnter && event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    if (current >= 0) next?.focus();
  }
  return (
    <div className="search" ref={whole} onKeyDown={move}>
      <Field {...field}>
        {(given) => <input type="search" autoComplete="off" maxLength={2000} value={value} placeholder={placeholder} autoFocus={autoFocus} onChange={({ target }) => onChange(target.value)} {...given} />}
      </Field>
      {children}
    </div>
  );
}

interface NumberProps extends Common {
  /** As it was typed. `typedNumber` reads it. */
  value: string;
  onChange: (value: string) => void;
  /** Stands in the field with the number. */
  unit: string;
  /** Where the unit goes. Behind the number if nobody says otherwise. */
  unitFirst?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
}

export function NumberField({ value, onChange, unit, unitFirst = false, placeholder, autoFocus, ...field }: NumberProps) {
  const sign = <span>{unit}</span>;
  return (
    <Field {...field}>
      {(given) => (
        // As a second label it gives its clicks to the number, and whoever listens hears the unit.
        <label className="with-unit">
          {unitFirst && sign}
          <input inputMode="decimal" autoComplete="off" value={value} placeholder={placeholder} autoFocus={autoFocus} onChange={({ target }) => onChange(target.value)} {...given} />
          {!unitFirst && sign}
        </label>
      )}
    </Field>
  );
}

/** What was typed as a mileage, in kilometers. `undefined` if nothing was, and `null` if it can't be read. */
export function typedKm(text: string, units: Units): number | null | undefined {
  if (text.trim() === '') return undefined;
  const distance = typedNumber(text, true);
  return distance === null ? null : toKm(distance, units);
}

/** A known mileage, as its owner would type it. */
export const kmText = (km: number | undefined, units: Units): string => (km === undefined ? '' : fromKm(km, units).toLocaleString('en-US'));

interface MileageProps extends Partial<Pick<Common, 'label' | 'problem'>> {
  /** While an entry is being changed, worked out without it. Otherwise it would contradict itself. */
  mileage: MileageNow;
  units: Units;
  /** The day it is about. */
  on: string;
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
}

/** Half a number contradicts everything, so somebody who is still typing isn't asked about it. */
const PAUSE = 700;

/** Suggests what it should be by now, but never fills it in, because a guess must not end up in the log as a reading. */
export function MileageField({ label = 'Mileage', problem, mileage, units, on, value, onChange, autoFocus }: MileageProps) {
  const [settled, settle] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => settle(value), PAUSE);
    return () => clearTimeout(timer);
  }, [value]);
  const guess = Math.round(fromKm(kmOn(mileage, on) ?? 0, units) / 100) * 100;
  const km = settled === value && typedKm(value, units);
  const other = km ? contradicts(mileage, { on, km }) : null;
  return (
    <NumberField
      label={label}
      unit={distanceUnit(units)}
      value={value}
      onChange={onChange}
      placeholder={guess ? `About ${guess.toLocaleString('en-US')}` : 'See the dash'}
      hint={other && `Is that right? On ${formatOn(other.on)}, it was ${formatDistance(other.km, units)}.`}
      problem={problem}
      {...(autoFocus && { autoFocus })}
    />
  );
}

interface DayProps extends Common {
  /** '2026-12-27', '2026-12' or '2026'. Empty while a date is being typed. */
  value: string;
  onChange: (value: string) => void;
  today: string;
  /** The first year it could have been, such as the car's own. */
  since?: number | undefined;
  /** For what is still to come. Otherwise it can't be after today. */
  future?: boolean;
}

const MONTHS = Array.from({ length: 12 }, (_, index) => new Date(2026, index).toLocaleDateString('en-US', { month: 'long' }));
const two = (number: number) => String(number).padStart(2, '0');

/** Nothing was picked, or a slip of the keys made it the year 270. */
export const isNoDay = (day: string): boolean => day < '1900';

/** Whoever types only '26' as the year means 2026, and the browser takes it for the year 26. */
function inFull(day: string, today: string, future: boolean): string {
  const full = day.replace(/^00(?=\d\d-)/, '20');
  return future || full <= today ? full : full.replace(/^20/, '19');
}

/** Often nobody knows the day of an old repair, so a month or a year will do. */
export function DayField({ label, hint, problem, value, onChange, today, since, future = false }: DayProps) {
  const [rough, setRough] = useState(value !== '' && value.length < 10);
  const [year = '', month = ''] = value.split('-');
  const thisYear = Number(today.slice(0, 4));
  const first = Math.min(since ?? thisYear - 30, year ? Number(year) : thisYear);
  const years = future ? Array.from({ length: 12 }, (_, index) => thisYear + index) : Array.from({ length: thisYear - first + 1 }, (_, index) => thisYear - index);
  const isPossible = (index: number) => future || `${year}-${two(index + 1)}` <= today.slice(0, 7);
  const change = (next: string) => {
    setRough(!rough);
    onChange(next);
  };
  return (
    <Field label={label} hint={hint} problem={problem}>
      {(given) => (
        <div className="day">
          {rough ? (
            <>
              <select {...given} value={year} onChange={({ target }) => onChange(month && `${target.value}-${month}` <= today.slice(0, 7) ? `${target.value}-${month}` : target.value)}>
                {years.map((one) => (
                  <option key={one}>{one}</option>
                ))}
              </select>
              <select aria-label="Month" value={month} onChange={({ target }) => onChange(target.value ? `${year}-${target.value}` : year)}>
                <option value="">Month not known</option>
                {MONTHS.map((name, index) => (
                  <option key={name} value={two(index + 1)} disabled={!isPossible(index)}>
                    {name}
                  </option>
                ))}
              </select>
              <button type="button" className="quiet" onClick={() => change(value.slice(0, 7) === today.slice(0, 7) || !month ? today : `${year}-${month}-01`)}>
                Pick a day
              </button>
            </>
          ) : (
            <>
              <input
                type="date"
                {...given}
                value={value}
                // Without a last day, a year can have six digits.
                max={future ? '9999-12-31' : today}
                onChange={({ target }) => onChange(target.value)}
                onBlur={() => value.startsWith('00') && onChange(inFull(value, today, future))}
              />
              <button type="button" className="quiet" onClick={() => change((value || today).slice(0, 7))}>
                I don’t know the day
              </button>
            </>
          )}
        </div>
      )}
    </Field>
  );
}

interface MoneyProps extends Common {
  value: string;
  onChange: (value: string) => void;
  /** What `currencyOf` says, or what the entry already has. */
  currency: string;
}

export function MoneyField({ currency, ...field }: MoneyProps) {
  return <NumberField {...field} unit={signOf(currency)} unitFirst />;
}

const signOf = (currency: string) => formatMoney({ amount: 0, currency }).replace(/[\d\s.,]/g, '') || currency;

/** What this owner last paid with, or what people around here do. */
export const currencyOf = (entries: readonly Entry[]): string =>
  entries.map((entry) => ('cost' in entry ? entry.cost?.currency : undefined)).find((currency) => currency !== undefined) ?? currencyFor(navigator.language);

/** As its owner would type it. */
export const costText = (amount: number | undefined): string => (amount === undefined ? '' : Number.isInteger(amount) ? String(amount) : amount.toFixed(2));

/** What was typed as a cost. `undefined` if nothing was, and `null` if it can't be read. */
export function typedMoney(text: string, currency: string): Money | null | undefined {
  if (text.trim() === '') return undefined;
  const amount = typedNumber(text);
  return amount === null ? null : { amount, currency };
}

interface ChoiceProps<T extends string> {
  label: string;
  hint?: ReactNode;
  options: readonly (readonly [value: T, name: string])[];
  value: T | undefined;
  onChange: (value: T) => void;
  /** For more than fit into one row: three in each. */
  isGrid?: boolean;
}

/** One of a few, all of them in sight. */
export function Choice<T extends string>({ label, hint, options, value, onChange, isGrid = false }: ChoiceProps<T>) {
  const id = useId();
  return (
    <fieldset aria-describedby={hint ? `${id}hint` : undefined}>
      <legend>{label}</legend>
      <div className={isGrid ? 'segments grid' : 'segments'}>
        {options.map(([option, name]) => (
          <label key={option}>
            <input type="radio" name={id} checked={option === value} onChange={() => onChange(option)} />
            {name}
          </label>
        ))}
      </div>
      {hint && (
        <p id={`${id}hint`} className="soft">
          {hint}
        </p>
      )}
    </fieldset>
  );
}

interface TickProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Its label. */
  children: ReactNode;
  /** A second line, in a softer color. */
  more?: ReactNode;
}

export function Tick({ checked, onChange, children, more }: TickProps) {
  return (
    <label className="tick">
      <input type="checkbox" checked={checked} onChange={({ target }) => onChange(target.checked)} />
      <span>
        {children}
        {more && <span className="soft">{more}</span>}
      </span>
    </label>
  );
}

/** Fields that few people need, folded away until somebody does. Open from the start if one of them is filled in. */
export function More({ label, open = false, children }: { label: string; open?: boolean; children: ReactNode }) {
  const [isOpen, setOpen] = useState(open);
  const first = useRef<HTMLDivElement>(null);
  const opened = useRef(isOpen);
  useLayoutEffect(() => {
    // The button is gone, so the keyboard goes on in what it brought up.
    if (isOpen && !opened.current) first.current?.querySelector<HTMLElement>('input, select, textarea')?.focus();
    opened.current = isOpen;
  }, [isOpen]);
  if (!isOpen) {
    return (
      <button type="button" className="quiet more-fields" onClick={() => setOpen(true)}>
        {label}
      </button>
    );
  }
  return (
    <div className="form" ref={first}>
      {children}
    </div>
  );
}
