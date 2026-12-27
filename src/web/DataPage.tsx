import { useRef, useState, type FormEvent } from 'react';
import { merge, packCopy, unpackCopy, type CarRecord, type GloveboxRecord } from '../core/records.ts';
import { canUseFolders } from './folder.ts';
import { CopyButton, download, type Say } from './parts.tsx';
import type { BrowserShelf, Folder } from './shelf.ts';

interface Props {
  records: GloveboxRecord[];
  cars: CarRecord[];
  folder: Folder | null;
  shelf: BrowserShelf;
  say: Say;
}

export function DataPage({ records, cars, folder, shelf, say }: Props) {
  return (
    <div className="narrow data">
      <h1>Your data</h1>
      <p>Your cars, check-ups and notes are kept in this browser, on this device. Glovebox has no server and sends them nowhere.</p>
      <ForClaude folder={folder} shelf={shelf} say={say} />
      <Copies records={records} shelf={shelf} say={say} />
      {cars.length > 0 && <Cars records={records} cars={cars} shelf={shelf} say={say} />}
    </div>
  );
}

const CONNECTOR = 'glovebox-mcp.mjs';
const COMMAND = `claude mcp add --scope user glovebox -- node "$PWD/${CONNECTOR}"`;

function ForClaude({ folder, shelf, say }: { folder: Folder | null; shelf: BrowserShelf; say: Say }) {
  const [problem, setProblem] = useState('');
  const attempt = (action: () => Promise<void>) => () => {
    setProblem('');
    action().catch((error: unknown) => setProblem(String(error)));
  };

  async function putConnector() {
    const answer = await fetch(CONNECTOR);
    const text = await answer.text();
    if (!answer.ok || !text.startsWith('#!')) throw new Error('The connector is missing on this server. It is made by "npm run build".');
    await shelf.putFile(CONNECTOR, text);
    say(`Saved ${CONNECTOR} to the folder.`);
  }

  return (
    <section>
      <h2>Let Claude read your check-ups</h2>
      {!canUseFolders() && (
        <p>This browser can’t save to a folder. Open Glovebox in Chrome or Edge on a computer, and bring your check-ups there with a copy. In any other chat with Claude, use “Copy for Claude” on the car’s page.</p>
      )}
      {canUseFolders() && !folder && (
        <>
          <p>Glovebox can also save everything to a folder on this device. Claude Code can then look things up there whenever you ask about a car.</p>
          <button type="button" className="button main" onClick={attempt(() => shelf.chooseFolder())}>
            Choose a folder
          </button>
        </>
      )}
      {folder && (
        <>
          {folder.state === 'connected' && <p>Everything is saved to the folder “{folder.name}” too.</p>}
          {folder.state === 'locked' && <p>The browser wants to know again if Glovebox may use the folder “{folder.name}”. Until then, new check-ups are only in this browser.</p>}
          {folder.state === 'failed' && (
            <p>
              Glovebox can’t use the folder “{folder.name}” right now. If it was moved or deleted, choose it again. <span className="soft">({folder.reason})</span>
            </p>
          )}
          {folder.state === 'connected' && (
            <ol className="steps">
              <li>
                <p>Save the connector, a small program for Claude, to the same folder. It needs Node.js 20 or newer.</p>
                <button type="button" className="button" onClick={attempt(putConnector)}>
                  Save the connector
                </button>
              </li>
              <li>
                <p>Open a terminal in that folder and run this once:</p>
                <pre tabIndex={0}>{COMMAND}</pre>
                <CopyButton text={() => COMMAND} copied="Copied." say={say}>
                  Copy the command
                </CopyButton>
              </li>
              <li>
                <p>Ask Claude Code something like “What has changed on my car since the last check-up?”</p>
              </li>
            </ol>
          )}
          <div className="actions">
            {folder.state === 'locked' && (
              <button type="button" className="button main" onClick={attempt(() => shelf.unlockFolder())}>
                Reconnect the folder
              </button>
            )}
            {folder.state === 'failed' && (
              <button type="button" className="button main" onClick={attempt(() => shelf.chooseFolder())}>
                Choose a folder
              </button>
            )}
            <button type="button" className="button" onClick={attempt(() => shelf.forgetFolder())}>
              Stop using this folder
            </button>
          </div>
        </>
      )}
      {problem && <p role="alert">That didn’t work. {problem}</p>}
    </section>
  );
}

function Copies({ records, shelf, say }: { records: GloveboxRecord[]; shelf: BrowserShelf; say: Say }) {
  const picker = useRef<HTMLInputElement>(null);

  async function add(file: File) {
    const theirs = unpackCopy(await file.text());
    if (!theirs) return say('This isn’t a copy made by Glovebox.');
    const known = new Map(records.map(({ id, at }) => [id, at]));
    const news = merge(records, theirs).filter(({ id, at }) => known.get(id) !== at);
    if (news.length === 0) return say('Everything in this file is already here.');
    await shelf.save(...news);
    const count = (kind: GloveboxRecord['kind'], one: string, many: string) => {
      const number = news.filter((record) => record.kind === kind).length;
      return number === 0 ? [] : `${number} ${number === 1 ? one : many}`;
    };
    say(`Added ${[count('car', 'car', 'cars'), count('check-up', 'check-up', 'check-ups'), count('note', 'note', 'notes')].flat().join(', ')}.`);
  }

  return (
    <section>
      <h2>Move or back up</h2>
      <p>A copy is one file with everything in it. Add it on another device to have the same cars there.</p>
      <div className="actions">
        <button
          type="button"
          className="button"
          disabled={records.length === 0}
          onClick={() => download(`glovebox-${new Date().toLocaleDateString('sv')}.json`, packCopy(records))}
        >
          Save a copy
        </button>
        <button type="button" className="button" onClick={() => picker.current?.click()}>
          Add from a copy
        </button>
        <input
          ref={picker}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void add(file);
          }}
        />
      </div>
    </section>
  );
}

function Cars({ records, cars, shelf, say }: { records: GloveboxRecord[]; cars: CarRecord[]; shelf: BrowserShelf; say: Say }) {
  function rename(event: FormEvent<HTMLFormElement>, car: CarRecord) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get('name')).trim();
    if (name === '' || name === car.name) return;
    void shelf.save({ ...car, name, at: new Date().toISOString() });
    say(`Renamed to ${name}.`);
  }

  function remove(car: CarRecord) {
    const all = records.filter((record) => (record.kind === 'car' ? record.id : record.car) === car.id);
    void shelf.remove(...all);
    say(`Deleted the ${car.name} with everything saved for it.`, () => void shelf.save(...all));
  }

  return (
    <section>
      <h2>Your cars</h2>
      {cars.map((car) => (
        <form key={car.id} className="car" onSubmit={(event) => rename(event, car)}>
          <input name="name" aria-label={`Name of the ${car.name}`} defaultValue={car.name} maxLength={80} autoComplete="off" />
          <button type="submit" className="button">
            Rename
          </button>
          <button type="button" className="button" aria-label={`Delete the ${car.name}`} onClick={() => remove(car)}>
            Delete
          </button>
        </form>
      ))}
    </section>
  );
}
