import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import type { Units } from '../core/format.ts';
import { looksOf } from '../core/looks.ts';
import { theCar } from '../core/name.ts';
import { openCopy } from '../core/copy.ts';
import { changed, only, type CarRecord, type GloveboxRecord } from '../core/records.ts';
import { commandFor, settingsFor, type Connector } from './connect.ts';
import { addCopy, saveCopy } from './copies.ts';
import './data-page.css';
import { DesktopShelf } from './desktop-shelf.ts';
import { desktop } from './desktop.ts';
import { canUseFolders } from './folder.ts';
import { useClaudeCode } from './ForClaude.tsx';
import { Arrow, CopyButton, type Say } from './parts.tsx';
import { link } from './route.ts';
import type { BrowserShelf, Folder } from './shelf.ts';
import { SideView } from './SideView.tsx';
import { UnitSwitch } from './UnitSwitch.tsx';

interface Props {
  records: GloveboxRecord[];
  /** Without the pretend ones. */
  cars: CarRecord[];
  folder: Folder | null;
  shelf: BrowserShelf | DesktopShelf;
  units: Units;
  onUnits: (units: Units) => void;
  say: Say;
}

/** Where everything is kept, how Claude gets to it, and the cars to rename, repaint or delete. */
export function DataPage({ records, cars, folder, shelf, units, onUnits, say }: Props) {
  const title = useRef<HTMLHeadingElement>(null);
  const inApp = shelf instanceof DesktopShelf;
  const copies = <Copies records={records} shelf={shelf} say={say} />;
  return (
    <div className="page data">
      <h1 ref={title} tabIndex={-1}>
        Your data
      </h1>
      {cars.length === 0 && copies}
      {inApp ? <OwnFolder folder={folder} shelf={shelf} say={say} /> : <InBrowser folder={folder} shelf={shelf} />}
      {cars.length > 0 && <Cars records={records} cars={cars} shelf={shelf} say={say} title={title} />}
      {inApp ? <ForClaudeFromApp folder={folder} say={say} /> : <ForClaude folder={folder} shelf={shelf} say={say} main={cars.length > 0} />}
      {cars.length > 0 && copies}
      <section>
        <h2>Units</h2>
        <div className="units">
          <UnitSwitch units={units} onUnits={onUnits} />
          <p className="soft">{units === 'us' ? 'Miles, °F and psi' : 'Kilometers, °C and kPa'}</p>
        </div>
      </section>
      <section>
        <h2>What leaves this {inApp ? 'computer' : 'device'}</h2>
        <p>Nothing by itself. Glovebox has no server and loads nothing from other websites. Your receipts are read on this {inApp ? 'computer' : 'device'} too.</p>
        <p>Claude only gets what you paste into a chat, or what it looks up once you connect it. When it looks at a receipt, it sees the whole picture, which can show your name, your address and the full VIN.</p>
        <p>A parts store that you open from here gets the year, make and model of your car and the name of the part, because they are in the link.</p>
        {inApp && <p>“Use your phone” only lets photos and PDFs in, and only while the code is on the screen.</p>}
        <p>From a check-up, only the last four characters of the VIN are saved. They show when one is about to land on the wrong car. The original of a receipt stays as it is.</p>
      </section>
      {desktop && <p className="soft">Glovebox {desktop.version}</p>}
    </div>
  );
}

/** For what can go wrong. The reason stands below what was pressed. */
function useAttempt() {
  const [problem, setProblem] = useState('');
  const section = useRef<HTMLElement>(null);
  const attempt = (action: () => Promise<void>) => () => {
    setProblem('');
    action()
      .catch((error: unknown) => setProblem(error instanceof Error ? error.message : String(error)))
      // Often the button is gone afterwards, and the keyboard needs a place to go on from.
      .finally(() => setTimeout(() => document.activeElement === document.body && section.current?.focus()));
  };
  return { attempt, section, alert: problem !== '' && <p role="alert">That didn’t work. {problem}</p> };
}

const PLACE = 'Where it is kept';

/** Writing over a file that can't be read could destroy what is in it. */
function LeftAlone({ files, changes }: { files: readonly string[] | undefined; changes: string }) {
  if (!files) return null;
  const [they, them] = files.length === 1 ? ['it', 'it'] : ['they', 'them'];
  return (
    <>
      <p>
        Glovebox can’t read {files.length === 1 ? 'this file' : 'these files'}, so it leaves {them} alone. Maybe another program is using {them}, {they} got damaged, or a newer Glovebox wrote {them}. {changes}
      </p>
      {files.map((file) => (
        <p key={file} className="path">
          <Breakable text={file} />
        </p>
      ))}
    </>
  );
}

function OwnFolder({ folder, shelf, say }: { folder: Folder | null; shelf: DesktopShelf; say: Say }) {
  const { attempt, section, alert } = useAttempt();
  const failed = folder?.state === 'failed';

  async function move() {
    await shelf.chooseFolder();
    const now = shelf.state().folder;
    if (now?.state !== 'connected' || now.path === folder?.path) return;
    say(failed ? 'Glovebox uses this folder now.' : 'Everything is in the new folder now. The old one keeps its files.');
  }

  return (
    <section ref={section} tabIndex={-1} aria-label={PLACE}>
      <p className="lead">Your cars and everything you log are files in one folder on this computer.</p>
      {folder?.path && (
        <p className="path">
          <Breakable text={folder.path} />
        </p>
      )}
      {failed && (
        <p role="status">
          Glovebox can’t use this folder right now. If it was moved or unplugged, choose it again. <span className="soft">({folder.reason})</span>
        </p>
      )}
      <LeftAlone files={folder?.unreadable} changes="What you change there is gone when you close Glovebox." />
      <div className="actions">
        {!failed && (
          <button type="button" className="button" onClick={attempt(() => shelf.showFolder())}>
            Show the folder
          </button>
        )}
        <button type="button" className={failed ? 'button main' : 'button'} onClick={attempt(move)}>
          Choose another folder
        </button>
      </div>
      {alert}
    </section>
  );
}

function InBrowser({ folder, shelf }: { folder: Folder | null; shelf: BrowserShelf }) {
  const { attempt, section, alert } = useAttempt();
  return (
    <section ref={section} tabIndex={-1} aria-label={PLACE}>
      <p className="lead">Your cars and everything you log are kept in this browser, on this device.</p>
      {folder?.state === 'connected' && <p>Everything is saved to the folder “{folder.name}” too.</p>}
      {folder?.state === 'locked' && <p>The browser wants to know again if Glovebox may use the folder “{folder.name}”. Until then, what you log is only in this browser.</p>}
      {folder?.state === 'failed' && (
        <p>
          Glovebox can’t use the folder “{folder.name}” right now. If it was moved or deleted, choose it again. <span className="soft">({folder.reason})</span>
        </p>
      )}
      <LeftAlone files={folder?.unreadable} changes="What you change there is only in this browser." />
      {folder && (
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
      )}
      {alert}
    </section>
  );
}

interface CarsProps {
  records: GloveboxRecord[];
  cars: CarRecord[];
  shelf: BrowserShelf | DesktopShelf;
  say: Say;
  /** Takes the focus when the last car goes, because this whole section goes with it. */
  title: RefObject<HTMLHeadingElement | null>;
}

function Cars({ records, cars, shelf, say, title }: CarsProps) {
  const heading = useRef<HTMLHeadingElement>(null);

  function remove(car: CarRecord) {
    const all = records.filter((record) => (record.kind === 'car' ? record.id : record.car) === car.id);
    void shelf.remove(...all);
    say(`Deleted ${theCar(car.name)} with everything saved for it.`, () => void shelf.save(...all));
    (cars.length > 1 ? heading : title).current?.focus();
  }

  return (
    <section>
      <h2 ref={heading} tabIndex={-1}>
        Your cars
      </h2>
      <ul className="rows">
        {cars.map((car) => (
          <li key={car.id}>
            <OwnCar
              car={car}
              onRename={(name) => {
                void shelf.save(changed(car, { name }));
                say(`Renamed to ${name}.`);
              }}
              onDelete={() => remove(car)}
            />
          </li>
        ))}
      </ul>
      <div className="actions">
        <a className="button" href={link({ demo: false, page: 'add' })}>
          Add a car
        </a>
      </div>
    </section>
  );
}

/** The name can be typed over right where it stands. */
function OwnCar({ car, onRename, onDelete }: { car: CarRecord; onRename: (name: string) => void; onDelete: () => void }) {
  const [name, setName] = useState(car.name);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => setName(car.name), [car.name]);

  function rename(event: FormEvent) {
    event.preventDefault();
    if (name.trim() !== '' && name.trim() !== car.name) return onRename(name.trim());
    setName(car.name);
    field.current?.select();
  }

  return (
    <form className="own-car" onSubmit={rename}>
      <SideView body={looksOf(car).body} />
      <input ref={field} value={name} onChange={(event) => setName(event.target.value)} aria-label={`Name of ${theCar(car.name)}`} maxLength={80} autoComplete="off" spellCheck={false} />
      <p>
        <button type="submit" className="quiet">
          Rename
        </button>
        <a className="quiet" href={link({ demo: false, page: 'looks', car: car.id })} aria-label={`Change its looks: ${car.name}`}>
          Change its looks
        </a>
        <button type="button" className="quiet" aria-label={`Delete ${theCar(car.name)}`} onClick={onDelete}>
          Delete
        </button>
      </p>
    </form>
  );
}

const FOR_CLAUDE = 'Talk to Claude about your cars';
const QUESTION = '“What should I do next on my car?”';

function ForClaudeFromApp({ folder, say }: { folder: Folder | null; say: Say }) {
  const isHere = useClaudeCode();
  const [app, setApp] = useState<'code' | 'desktop'>('code');
  const [connector, setConnector] = useState<Connector | null>(null);
  // It names the folder, so it is another one after every move.
  const path = folder?.path;
  useEffect(() => {
    let wanted = true;
    void desktop?.connector().then((found) => wanted && setConnector(found));
    return () => void (wanted = false);
  }, [path]);

  const knows = 'Claude knows the log, the care plan, the check-ups and the parts of every car. It writes into the log what you tell it, goes through receipts that Glovebox couldn’t file, and compares prices for parts.';
  const connect = (
    <>
      <div className="segments" role="group" aria-label="Which Claude">
        <button type="button" aria-pressed={app === 'code'} onClick={() => setApp('code')}>
          Claude Code
        </button>
        <button type="button" aria-pressed={app === 'desktop'} onClick={() => setApp('desktop')}>
          Claude Desktop
        </button>
      </div>
      {connector && app === 'code' && (
        <ol className="steps">
          <li>
            <p>Copy this command, paste it into a terminal such as PowerShell, and press Enter.</p>
            <Snippet text={commandFor(connector)} what="the command" copied="Copied. Paste it into a terminal." say={say} />
            <p className="soft">
              If Claude was connected to another folder before, run <code>claude mcp remove glovebox</code> first.
            </p>
          </li>
          <li>
            <p>Ask Claude Code something like {QUESTION}</p>
          </li>
        </ol>
      )}
      {connector && app === 'desktop' && (
        <ol className="steps">
          <li>
            <p>In Claude Desktop, open Settings, then Developer, and press “Edit Config”. It shows you a file.</p>
          </li>
          <li>
            <p>Open that file, put these settings in and save it.</p>
            <Snippet text={settingsFor(connector)} what="the settings" copied="Copied. Paste it into the file." say={say} />
            <p className="soft">If the file lists other servers already, add only the part called “glovebox”.</p>
          </li>
          <li>
            <p>Quit Claude Desktop completely, open it again and ask something like {QUESTION}</p>
          </li>
        </ol>
      )}
    </>
  );
  return (
    <section>
      <h2>{FOR_CLAUDE}</h2>
      {isHere ? (
        <>
          <p>Press “Ask Claude” on a car’s page, and Claude Code opens with a question typed in. {knows}</p>
          <details>
            <summary>
              <Arrow to="right" />
              Ask from anywhere else
            </summary>
            {connect}
          </details>
        </>
      ) : (
        <>
          <p>Once connected, {knows}</p>
          {connect}
        </>
      )}
    </section>
  );
}

const CONNECTOR = 'glovebox-mcp.mjs';
const COMMAND = `claude mcp add --scope user glovebox -- node "$PWD/${CONNECTOR}"`;

function ForClaude({ folder, shelf, say, main }: { folder: Folder | null; shelf: BrowserShelf; say: Say; main: boolean }) {
  const { attempt, section, alert } = useAttempt();

  async function putConnector() {
    const answer = await fetch(CONNECTOR);
    const text = await answer.text();
    if (!answer.ok || !text.startsWith('#!')) throw new Error('The connector is missing on this server. It is made by "npm run build".');
    await shelf.putFile(CONNECTOR, text);
    say(`Saved ${CONNECTOR} to the folder.`);
  }

  return (
    <section ref={section} tabIndex={-1} aria-label={FOR_CLAUDE}>
      <h2>{FOR_CLAUDE}</h2>
      {!canUseFolders() ? (
        <p>This browser can’t save to a folder. Open Glovebox in Chrome or Edge on a computer, and bring your cars there with a copy. In any other chat with Claude, use “Copy for Claude” on the car’s page.</p>
      ) : !folder ? (
        <>
          <p>Glovebox can also save everything to a folder on this device. Claude Code can then look things up there whenever you ask about a car.</p>
          <div className="actions">
            <button type="button" className={main ? 'button main' : 'button'} onClick={attempt(() => shelf.chooseFolder())}>
              Choose a folder
            </button>
          </div>
        </>
      ) : folder.state !== 'connected' ? (
        <p>Claude Code can look things up again as soon as Glovebox can use the folder “{folder.name}”.</p>
      ) : (
        <ol className="steps">
          <li>
            <p>Save the connector, a small program for Claude, to the folder “{folder.name}”. It needs Node.js 20 or newer.</p>
            <button type="button" className="button" onClick={attempt(putConnector)}>
              Save the connector
            </button>
          </li>
          <li>
            <p>Open a terminal in that folder and run this command once.</p>
            <Snippet text={COMMAND} what="the command" copied="Copied. Paste it into the terminal." say={say} />
          </li>
          <li>
            <p>Ask Claude Code something like {QUESTION}</p>
          </li>
        </ol>
      )}
      {alert}
    </section>
  );
}

/** Something to paste elsewhere. It is long and only for programs, so it is folded away. */
function Snippet({ text, what, copied, say }: { text: string; what: string; copied: string; say: Say }) {
  return (
    <>
      <CopyButton text={() => text} copied={copied} say={say}>
        Copy {what}
      </CopyButton>
      <details>
        <summary>
          <Arrow to="right" />
          Show {what}
        </summary>
        <pre>
          <Breakable text={text} />
        </pre>
      </details>
    </>
  );
}

/** Long paths break between two folders and not within a name. */
function Breakable({ text }: { text: string }): ReactNode {
  return text.split(/(?<=[\\/])(?![\\/])/).map((part, index) => (
    <Fragment key={index}>
      {index > 0 && <wbr />}
      {part}
    </Fragment>
  ));
}

const COPIES = 'Move or back up';

/** Without a car there is nothing to save yet, but maybe something to bring. */
function Copies({ records, shelf, say }: { records: GloveboxRecord[]; shelf: BrowserShelf | DesktopShelf; say: Say }) {
  const picker = useRef<HTMLInputElement>(null);
  const { attempt, section, alert } = useAttempt();
  const empty = records.length === 0;
  const papers = only(records, 'paper').length;

  async function save() {
    const missing = await saveCopy(shelf, records);
    if (missing > 0) say(`The copy has everything but ${missing === 1 ? 'one receipt' : `${missing} receipts`}. ${missing === 1 ? 'Its file is' : 'Their files are'} gone.`);
  }

  async function add(file: File) {
    const copy = await openCopy(new Uint8Array(await file.arrayBuffer())).catch(() => {
      throw new Error('Glovebox can’t unpack this file. Save a new copy where your cars are, then add that one.');
    });
    if (!copy) return say('This isn’t a copy made by Glovebox.');
    await addCopy({ shelf, say }, copy);
  }

  return (
    <section ref={section} tabIndex={-1} aria-label={COPIES}>
      <h2>{empty ? 'Bring your cars here' : COPIES}</h2>
      {empty ? (
        <p>Where your cars are now, open “Your data” and save a copy. It is one file with everything in it. Then add it here.</p>
      ) : (
        <p>A copy is one file with everything in it{papers > 0 && ', receipts too'}. Add it on another device to have the same cars there.</p>
      )}
      <div className="actions">
        {!empty && (
          <button type="button" className="button" onClick={attempt(save)}>
            Save a copy
          </button>
        )}
        <button type="button" className={empty ? 'button main' : 'button'} onClick={() => picker.current?.click()}>
          Add from a copy
        </button>
        <input
          ref={picker}
          type="file"
          accept=".json,.zip,application/json,application/zip"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) attempt(() => add(file))();
          }}
        />
      </div>
      {alert}
    </section>
  );
}
