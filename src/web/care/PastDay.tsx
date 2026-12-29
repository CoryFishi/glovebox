import type { ReactNode } from 'react';
import { Field } from '../fields.tsx';
import { dayFrom } from './answers.ts';

const MONTHS = Array.from({ length: 12 }, (_, index) => new Date(2026, index).toLocaleDateString('en-US', { month: 'long' }));
const two = (number: number) => String(number).padStart(2, '0');

interface Props {
  label: string;
  hint?: ReactNode;
  problem?: string | undefined;
  /** '2024-05-11', '2024-05', '2024' or nothing. */
  value: string;
  onChange: (value: string) => void;
  today: string;
  /** The first year it could have been. */
  from: number;
}

/** A day long ago. It asks for the year first, because often that is all somebody remembers. */
export function PastDay({ value, onChange, today, from, ...field }: Props) {
  const [year = '', month = '', day = ''] = value.split('-');
  const thisYear = Number(today.slice(0, 4));
  const years = Array.from({ length: thisYear - from + 1 }, (_, index) => String(thisYear - index));
  const days = month ? new Date(Number(year), Number(month), 0).getDate() : 0;
  const change = (...parts: string[]) => onChange(dayFrom(parts, today));
  return (
    <Field {...field}>
      {(given) => (
        <div className="setup-day">
          <select {...given} value={year} onChange={({ target }) => change(target.value, month, day)}>
            <option value="">Year</option>
            {years.map((one) => (
              <option key={one}>{one}</option>
            ))}
          </select>
          <select aria-label="Month" value={month} disabled={!year} onChange={({ target }) => change(year, target.value, day)}>
            <option value="">Month</option>
            {MONTHS.map((name, index) => (
              <option key={name} value={two(index + 1)} disabled={`${year}-${two(index + 1)}` > today}>
                {name}
              </option>
            ))}
          </select>
          <select aria-label="Day" value={day} disabled={!month} onChange={({ target }) => change(year, month, target.value)}>
            <option value="">Day</option>
            {Array.from({ length: days }, (_, index) => (
              <option key={index} value={two(index + 1)} disabled={`${year}-${month}-${two(index + 1)}` > today}>
                {index + 1}
              </option>
            ))}
          </select>
        </div>
      )}
    </Field>
  );
}
