import { useRef, useState, type FormEvent } from 'react';
import { explainBank } from '../core/codes.ts';
import { codesNow, findingsOf, headlineOf, type CodeNow } from '../core/compare.ts';
import { formatDay, formatMoment, formatReading, type Units } from '../core/format.ts';
import { SHOWN } from '../core/readings.ts';
import { newNote, type CarRecord, type CheckUp, type CodeList, type Note } from '../core/records.ts';
import { carReport, engineText } from '../core/report.ts';
import { CopyButton, type Say } from './parts.tsx';
import { ReadingsTable } from './ReadingsTable.tsx';
import { link } from './route.ts';
import type { Shelf } from './shelf.ts';

interface Props {
  car: CarRecord;
  checkUps: CheckUp[];
  notes: Note[];
  units: Units;
  onUnits: (units: Units) => void;
  demo: boolean;
  shelf: Shelf;
  say: Say;
}

export function CarPage({ car, checkUps, notes, units, onUnits, demo, shelf, say }: Props) {
  const [latest, ...earlier] = checkUps;
  const noteField = useRef<HTMLTextAreaElement>(null);
  const headline = latest ? headlineOf(latest, earlier, units) : { text: 'No check-up yet', look: false };

  return (
    <>
      <section className={headline.look ? 'band lit' : 'band'}>
        <h1>{headline.text}</h1>
        <p>
          {latest ? `${car.name} on ${formatMoment(latest.at)}. ${engineText(latest)}` : `${car.name}. The first check-up shows how the car is now. Later ones show what has changed.`}
        </p>
        <div className="actions">
          <a className="button main" href={link({ demo, page: 'check-up', car: car.id })}>
            Run a check-up
          </a>
          {latest && (
            <CopyButton text={() => carReport(car, checkUps, notes, units, true)} copied="Copied. Paste it into a chat with Claude." say={say}>
              Copy for Claude
            </CopyButton>
          )}
          <button type="button" className="button" onClick={() => noteField.current?.focus()}>
            Add a note
          </button>
        </div>
      </section>

      <div className="columns">
        {latest && (
          <div>
            <Codes checkUp={latest} earlier={earlier} units={units} />
            <Findings checkUp={latest} earlier={earlier} units={units} />
            <About checkUp={latest} say={say} />
          </div>
        )}
        <Notes car={car} notes={notes} field={noteField} shelf={shelf} say={say} />
      </div>

      {latest && (
        <ReadingsTable
          checkUps={checkUps}
          units={units}
          onUnits={onUnits}
          onDelete={(checkUp) => {
            void shelf.remove(checkUp);
            say(`Deleted the check-up from ${formatDay(checkUp.at)}.`, () => void shelf.save(checkUp));
          }}
        />
      )}
    </>
  );
}

const STATES: Record<CodeList, string> = {
  stored: 'Stored: the car has confirmed this fault.',
  pending: 'Pending: seen, but not confirmed yet.',
  permanent: 'Permanent: stays until the car has seen for itself that the fault is gone.',
};

function Codes({ checkUp, earlier, units }: { checkUp: CheckUp; earlier: CheckUp[]; units: Units }) {
  const codes = codesNow(checkUp, earlier);
  const missing = Object.entries(checkUp.codes).filter(([, list]) => list === null).map(([name]) => name);
  const { freezeFrame } = checkUp;
  return (
    <section>
      <h2>Codes</h2>
      {codes.length > 0 && (
        <ul className="codes">
          {codes.map((code) => (
            <Code key={code.code} {...code} />
          ))}
        </ul>
      )}
      {codes.length === 0 && missing.length === 0 && <p>None in the engine and emissions computers.</p>}
      {missing.length > 0 && <p>The car didn’t answer when asked for its {missing.join(' and ')} codes, so there may be some.</p>}
      {freezeFrame && (
        <details>
          <summary>What the engine was doing when {freezeFrame.code} was stored</summary>
          <dl className="pairs">
            {SHOWN.map(({ id, name, unit }) => {
              const value = freezeFrame.readings[id];
              return value === undefined ? null : (
                <div key={id}>
                  <dt>{name}</dt>
                  <dd>{formatReading(id, value, unit, units)}</dd>
                </div>
              );
            })}
          </dl>
        </details>
      )}
      <p className="soft">Faults in the airbags, brakes, steering or body don’t show up here.</p>
    </section>
  );
}

function Code({ code, meaning, state, since }: CodeNow) {
  return (
    <li>
      <h3>
        {code} <span>{meaning}</span>
      </h3>
      <p>{[STATES[state], `First seen on ${formatDay(since)}.`, explainBank(meaning)].filter(Boolean).join(' ')}</p>
    </li>
  );
}

function Findings({ checkUp, earlier, units }: { checkUp: CheckUp; earlier: CheckUp[]; units: Units }) {
  const findings = findingsOf(checkUp, earlier, units);
  return (
    <section>
      <h2>What stands out</h2>
      {findings.length > 0 && (
        <ul className="findings">
          {findings.map(({ text, look }) => (
            <li key={text} className={look ? 'look' : undefined}>
              {look && <span className="hidden">Needs a look: </span>}
              {text}
            </li>
          ))}
        </ul>
      )}
      {findings.length === 0 && earlier.length > 0 && <p>Nothing.</p>}
      {earlier.length === 0 && <p>This is the first check-up, so there is nothing to compare it with yet.</p>}
    </section>
  );
}

const NETWORKS: Record<string, string> = {
  1: 'J1850 PWM',
  2: 'J1850 VPW',
  3: 'ISO 9141-2',
  4: 'KWP2000, slow start',
  5: 'KWP2000, fast start',
  6: 'CAN, 11-bit, 500 kbit/s',
  7: 'CAN, 29-bit, 500 kbit/s',
  8: 'CAN, 11-bit, 250 kbit/s',
  9: 'CAN, 29-bit, 250 kbit/s',
};

function About({ checkUp, say }: { checkUp: CheckUp; say: Say }) {
  const tests = Object.entries(checkUp.selfTests ?? {});
  const named = (wanted: boolean) => tests.filter(([, done]) => done === wanted).map(([name]) => name.toLowerCase()).join(', ');
  const rows: [string, string][] = [
    ['Standard', checkUp.standard === 'newer' ? 'OBD on UDS (SAE J1979-2), the newer one' : 'OBD-II (SAE J1979), the classic one'],
    ['Network', NETWORKS[checkUp.protocol] ?? `Number ${checkUp.protocol}`],
    ['Adapter', checkUp.adapter],
    ['Car software', checkUp.software.join(', ') || 'Not reported'],
    ['Self-tests finished', named(true) || 'None'],
    ['Self-tests still to run', named(false) || 'None'],
  ];
  return (
    <details>
      <summary>How this check-up was made</summary>
      <dl className="pairs">
        {rows.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <CopyButton className="quiet" text={() => checkUp.log.join('\n')} copied="Copied. The VIN is left out." say={say}>
        Copy the raw data
      </CopyButton>
    </details>
  );
}

function Notes({ car, notes, field, shelf, say }: { car: CarRecord; notes: Note[]; field: React.RefObject<HTMLTextAreaElement | null>; shelf: Shelf; say: Say }) {
  const [text, setText] = useState('');

  function save(event: FormEvent) {
    event.preventDefault();
    if (text.trim() === '') return field.current?.focus();
    void shelf.save(newNote(car.id, text, 'owner'));
    setText('');
    say('Note saved.');
  }

  return (
    <section className="notes">
      <h2>Notes</h2>
      <form onSubmit={save}>
        <label htmlFor="note">Repairs, noises, anything worth remembering</label>
        <textarea id="note" ref={field} rows={3} maxLength={2000} value={text} onChange={(event) => setText(event.target.value)} />
        <button type="submit" className="button">
          Save note
        </button>
      </form>
      {notes.length > 0 && (
        <ul>
          {notes.map((note) => (
            <li key={note.id}>
              <p>{note.text}</p>
              <p className="soft">
                {formatDay(note.at)}, {note.by === 'claude' ? 'by Claude' : 'by you'}
                <button
                  type="button"
                  className="quiet"
                  aria-label={`Delete the note from ${formatDay(note.at)}`}
                  onClick={() => {
                    void shelf.remove(note);
                    say('Deleted the note.', () => void shelf.save(note));
                  }}
                >
                  Delete
                </button>
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
