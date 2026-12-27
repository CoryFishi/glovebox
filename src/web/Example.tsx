import { useEffect, useState } from 'react';
import { codesOf, headlineOf } from '../core/compare.ts';
import { demoRecords } from '../core/demo.ts';
import { formatDay, formatReading, type Units } from '../core/format.ts';
import { checkUpsOf, notesOf, type CheckUp, type GloveboxRecord } from '../core/records.ts';

const CAR = '2008-pontiac-torrent';

/** Shows what a history is good for, with the pretend car from the demo. */
export function Example({ units }: { units: Units }) {
  const [records, setRecords] = useState<GloveboxRecord[]>([]);
  useEffect(() => void demoRecords().then(setRecords), []);

  const checkUps = checkUpsOf(records, CAR);
  const [latest, ...earlier] = checkUps;
  const entries = [...checkUps, ...notesOf(records, CAR)].sort((a, b) => a.at.localeCompare(b.at));
  const trim = ({ readings: { long_trim_1: reading } }: CheckUp) => (reading ? `Fuel correction ${formatReading('long_trim_1', reading.average, '%', units)}` : '');
  const codes = (checkUp: CheckUp) => [...codesOf(checkUp)].map(([code, state]) => `${code} ${state}`).join(', ') || 'no codes';

  return (
    <figure>
      <ol>
        {entries.map((entry) => (
          <li key={entry.id} className={entry === latest ? 'lit' : undefined}>
            <time dateTime={entry.at}>{formatDay(entry.at)}</time>
            {entry.kind === 'note' && <p>“{entry.text}”</p>}
            {entry.kind === 'check-up' && (
              <p>
                {entry === latest && <strong>{headlineOf(entry, earlier, units).text}</strong>}
                {trim(entry)}, {codes(entry)}
              </p>
            )}
          </li>
        ))}
      </ol>
      <figcaption>An example with a pretend car. Its readings moved for months before the warning light came on.</figcaption>
    </figure>
  );
}
