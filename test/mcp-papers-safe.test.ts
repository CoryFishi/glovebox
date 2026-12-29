import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { appendFile, readdir, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import { filePath, INBOX, papersIn, parseRecord, REMOVED, type Entry, type Paper } from '../src/core/records.ts';
import { civic, entry, torrent } from './log.ts';
import { connectTo, filesIn, keyOf, newFolder, paperOf, putIn, removeFolder, save, saved, savePaper, type Connector } from './mcp-client.ts';

/** A Glovebox folder with one server or two on it. */
interface Place {
  root: string;
  servers: Connector[];
  call: Connector['call'];
}

/** They all start before the first test, so that a slow start can't disturb what has to happen at one moment. */
const [single, double]: [Place[], Place[]] = [[], []];

async function newPlace(servers: number): Promise<Place> {
  const root = await newFolder();
  await save(root, [torrent, civic]);
  const all = await Promise.all(Array.from({ length: servers }, () => connectTo(root)));
  return { root, servers: all, call: all[0]!.call };
}

const isWindows = process.platform === 'win32';
/** How long a new file has to lie still before the server takes it. */
const STILL = 700;
/** Milliseconds between two calls that get in each other's way. Each row has servers of its own, because it takes a while until all is settled. */
const DELAYS = [[0, 6, 15], [3, 10, 25]];

const wipers = (papers: string[], on = '2026-11-10'): Record<string, unknown> => ({ car: 'torrent', on, jobs: ['wipers'], papers });
const paperIn = (text: string): string => /\(paper (\S+)\)/.exec(text)?.[1] ?? '';

async function entriesWith(root: string, paper: string): Promise<string[]> {
  const files = (await readdir(join(root, torrent.id))).filter((name) => name.endsWith('.json'));
  const records = await Promise.all(files.map(async (name) => parseRecord(JSON.parse(await readFile(join(root, torrent.id, name), 'utf8')))));
  return records.flatMap((record) => (record && papersIn(record as Entry).includes(`${torrent.id}/${paper}`) ? keyOf(record) : []));
}

/** Holds on to a file as a program does that shows it: others can read it, but not move or delete it. */
async function heldBy(path: string): Promise<() => Promise<void>> {
  const program = spawn('powershell', ['-NoProfile', '-Command', `$file = [IO.File]::Open('${path}', 'Open', 'Read', 'Read'); 'ready'; [Console]::In.ReadLine(); $file.Close()`], { windowsHide: true });
  await once(program.stdout, 'data');
  return async () => {
    program.stdin.end('\n');
    await once(program, 'exit');
  };
}

/** The app reads a new paper whenever it gets to it. */
async function readByApp(root: string, key: string, found: object): Promise<void> {
  const path = join(root, torrent.id, `${key}.json`);
  const paper = JSON.parse(await readFile(path, 'utf8')) as Paper;
  await writeFile(path, JSON.stringify({ ...paper, ...found, at: new Date(Date.parse(paper.at) + 1000).toISOString() }));
}

describe('papers when something comes in between', { concurrency: true }, () => {
  before(async () => {
    const [ones, twos] = await Promise.all([1, 2].map((servers) => Promise.all(Array.from({ length: servers === 1 ? 11 : 4 }, () => newPlace(servers)))));
    single.push(...ones!);
    double.push(...twos!);
  });

  after(async () => {
    for (const { root, servers } of [...single, ...double]) {
      await Promise.all(servers.map(({ client }) => client.close()));
      await removeFolder(root);
    }
  });

  for (const [row, delays] of DELAYS.entries()) {
    test(`two connectors never file the same receipt, even ${delays.join(', ')} ms apart`, async () => {
      const { root, servers, call } = double[row]!;
      for (const delay of delays) await putIn(root, `same ${delay}.txt`, `Receipt ${delay}`);
      await pause(STILL);
      for (const [index, delay] of delays.entries()) {
        const input = wipers([`same ${delay}.txt`], `2026-0${index + 1}-10`);
        const answers = await Promise.all(servers.map(({ call }, number) => pause(number * delay).then(() => call('log_work', input))));
        const texts = answers.map(({ text }) => text).join('\n---\n');
        const done = answers.filter(({ failed }) => !failed);
        assert.ok(done.length <= 1, texts);
        // If both gave it up, one of them alone can do it.
        const right = done[0] ?? (await call('log_work', input));
        assert.deepEqual(await entriesWith(root, paperIn(right.text)), [right.key], texts);
        assert.equal(await readFile(join(root, torrent.id, `${paperIn(right.text)}.txt`), 'utf8'), `Receipt ${delay}`);
      }
      const files = Object.keys(await filesIn(root)).filter((name) => !name.endsWith('/car.json'));
      assert.equal(files.filter((name) => name.endsWith('-paper.json')).length, delays.length);
      // Two that give up at the same moment can leave a second copy in the inbox.
      assert.deepEqual(files.filter((name) => !name.startsWith(`${torrent.id}/`) && !name.startsWith(`${INBOX}/`) || name.endsWith('.tmp')), []);
    });

    test(`two connectors never make two entries from the same paper, even ${delays.join(', ')} ms apart`, async () => {
      const { root, servers, call } = double[DELAYS.length + row]!;
      for (const [index, delay] of delays.entries()) {
        const paper = paperOf(torrent.id);
        await savePaper(root, paper);
        const input = wipers([keyOf(paper)], `2026-0${index + 1}-10`);
        const answers = await Promise.all(servers.map((server, number) => pause(number * delay).then(() => server.call('log_work', input))));
        const right = answers.filter(({ failed }) => !failed).map(({ key }) => key);
        assert.deepEqual(await entriesWith(root, keyOf(paper)), right, answers.map(({ text }) => text).join('\n---\n'));
        assert.ok(right.length <= 1);
        // If both gave it up, one of them alone can do it.
        if (right.length === 0) assert.equal((await call('log_work', input)).failed, false);
      }
    });
  }

  test('an entry that follows its paper a moment later is waited for', async () => {
    const { root, call } = single[0]!;
    const paper = paperOf(torrent.id);
    await savePaper(root, paper);
    await utimes(join(root, ...filePath(paper)), new Date(), new Date());
    const answer = call('log_work', wipers([keyOf(paper)]));
    await pause(400);
    const first = { ...entry(torrent, 'work', '2026-11-10', { jobs: ['wipers'] }), papers: [paper.id], auto: {} };
    await save(root, [first]);
    assert.match((await answer).text, /^Nothing was saved, because this paper is already in the log, with:/);
    assert.deepEqual(await entriesWith(root, keyOf(paper)), [keyOf(first)]);
  });

  test('if the app files the same paper a moment later, only its entry stays', async () => {
    const { root, call } = single[10]!;
    const [arrived, waiting] = [paperOf(torrent.id, { hash: createHash('sha256').update('both').digest('hex').slice(0, 32) }), paperOf(torrent.id)];
    await putIn(root, 'both.txt', 'both');
    await savePaper(root, waiting);
    const works = async () => (await readdir(join(root, torrent.id))).filter((name) => name.endsWith('-work.json'));
    for (const [index, [given, paper]] of ([['both.txt', arrived], [keyOf(waiting), waiting]] as const).entries()) {
      const answer = call('log_work', wipers([given], `2026-0${index + 1}-10`));
      // It has been reading all the while, and doesn't know about Claude's entry yet.
      while ((await works()).length === index) await pause(5);
      const its = { ...entry(torrent, 'work', `2026-0${index + 1}-12`, { jobs: ['wipers'] }), papers: [paper.id], auto: {} };
      await savePaper(root, paper);
      await save(root, [its]);
      const { text } = await answer;
      assert.ok(text.startsWith('Nothing was saved, because the app or somebody else filed the same paper at the same moment'), text);
      assert.deepEqual(await entriesWith(root, keyOf(paper)), [keyOf(its)]);
      assert.equal((await works()).length, index + 1);
    }
  });

  test('a file that another program holds on to stays where it is, and nothing is saved', { skip: !isWindows }, async () => {
    const { root, call } = single[1]!;
    const paper = paperOf(torrent.id);
    await savePaper(root, paper);
    const files = [await putIn(root, 'held.txt', 'held'), join(root, ...filePath(paper)).replace(/json$/, 'txt')];
    const before = await filesIn(root);
    const letGo = await Promise.all(files.map(heldBy));
    assert.match((await call('log_work', wipers(['held.txt']))).text, /^Another program holds on to “held\.txt”, so nothing was changed\. Ask the owner to close it there, and try again\.$/);
    assert.match((await call('delete_entry', { key: keyOf(paper) })).text, /^Another program holds on to “.*-paper\.txt”, so nothing was changed\./);
    assert.deepEqual(await filesIn(root), before);
    await Promise.all(letGo.map((close) => close()));
    assert.equal((await call('log_work', wipers(['held.txt']))).failed, false);
    assert.equal((await call('delete_entry', { key: keyOf(paper) })).failed, false);
  });

  test('a move that can’t be finished is taken back', { skip: !isWindows }, async () => {
    const { root, call } = single[2]!;
    const paper = paperOf(torrent.id);
    await savePaper(root, paper);
    assert.equal((await call('log_work', wipers([keyOf(paper)]))).failed, false);
    const before = await filesIn(root);
    const letGo = await heldBy(join(root, ...filePath(paper)));
    const { text } = await call('change_paper', { paper: keyOf(paper), car: 'civic' });
    await letGo();
    assert.match(text, /^Another program holds on to “.*-paper\.json”, so nothing was changed\./);
    assert.deepEqual(await filesIn(root), before);
    assert.match((await call('change_paper', { paper: keyOf(paper), car: 'civic' })).text, /^Moved from the 2008 Pontiac Torrent to the 2026 Honda Civic Hybrid\./);
  });

  test('a file that disappears while Claude looks at it leaves nothing behind', async () => {
    const { root, call } = single[3]!;
    for (const [tool, input] of [['get_papers', { paper: 'gone.txt' }], ['log_work', wipers(['gone.txt'])]] as const) {
      const path = await putIn(root, 'gone.txt', 'gone');
      const answer = call(tool, input);
      await pause(STILL / 2);
      await rm(path);
      assert.match((await answer).text, /^“gone\.txt” isn’t there any more, so nothing was changed\./, tool);
      assert.deepEqual(Object.keys(await filesIn(root)).filter((name) => !name.endsWith('/car.json')), []);
    }
  });

  test('a file that somebody is still writing has to wait', async () => {
    const { root, call } = single[4]!;
    const path = await putIn(root, 'growing.txt', 'Page 1');
    const answer = call('log_work', wipers(['growing.txt']));
    await pause(STILL / 2);
    await appendFile(path, ', page 2');
    assert.match((await answer).text, /^Another program is still writing “growing\.txt”\. Try again in a moment\.$/);
    assert.deepEqual(await readdir(join(root, INBOX)), ['growing.txt']);
    const { text } = await call('log_work', wipers(['growing.txt']));
    assert.equal(await readFile(join(root, torrent.id, `${paperIn(text)}.txt`), 'utf8'), 'Page 1, page 2');
  });

  test('if the rest can’t be saved, the receipt goes back into the inbox', async () => {
    const { root, call } = single[5]!;
    const problem = entry(torrent, 'noticed', '2026-11-02', { text: 'Streaks on the windshield' });
    const [folder, file] = filePath(problem);
    await save(root, [problem]);
    // A sync program left two versions of it, and something has broken the first one.
    await writeFile(join(root, folder, file.replace('.json', '.sync-conflict-20261220.json')), JSON.stringify(problem));
    await writeFile(join(root, folder, file), '{"kind":');
    await putIn(root, 'blades.txt', 'blades');
    const before = await filesIn(root);
    const { text, failed } = await call('log_work', { ...wipers(['blades.txt']), fixes: [keyOf(problem)] });
    assert.equal(failed, true);
    assert.match(text, /can’t be read, so Glovebox left it as it is/);
    assert.deepEqual(await filesIn(root), before);
  });

  test('undo works after the app has read the paper, and what it read stays', async () => {
    const { root, call } = single[6]!;
    await putIn(root, 'late.txt', 'late');
    const { text, key } = await call('log_work', wipers(['late.txt']));
    await readByApp(root, paperIn(text), { pages: 2, turned: [90, 0], open: [1] });
    assert.equal((await call('undo', { key })).failed, false);
    assert.deepEqual(Object.keys(await filesIn(root)).filter((name) => !name.endsWith('/car.json')), [`${INBOX}/late.txt`]);

    const paper = paperOf(torrent.id);
    await savePaper(root, paper);
    await call('change_paper', { paper: keyOf(paper), kept: true });
    await readByApp(root, keyOf(paper), { pages: 2 });
    assert.equal((await call('undo', { key: keyOf(paper) })).failed, false);
    const { at: _, ...rest } = paper;
    assert.deepEqual(await saved(root, torrent.id, keyOf(paper)), { ...rest, pages: 2 });
  });

  test('undo leaves a paper that has got another entry since', async () => {
    const { root, call } = single[7]!;
    await putIn(root, 'shared.txt', 'shared');
    const { text, key } = await call('log_work', wipers(['shared.txt']));
    const mine = { ...entry(torrent, 'note', '2026-11-20', { text: 'Ask for the refund' }), papers: [`${torrent.id}/${paperIn(text)}`] };
    await save(root, [mine]);
    const before = await filesIn(root);
    const refused = await call('undo', { key });
    assert.equal(refused.failed, true);
    assert.ok(refused.text.startsWith(`Another entry has the same paper by now (key ${keyOf(mine)}), so nothing was taken back.`), refused.text);
    assert.deepEqual(await filesIn(root), before);
  });

  test('undo doesn’t bring an entry back if its paper has got another one since', async () => {
    const { root, call } = single[9]!;
    const paper = paperOf(torrent.id);
    await savePaper(root, paper);
    const { key } = await call('log_work', wipers([keyOf(paper)]));
    await call('delete_entry', { key });
    const second = await call('add_note', { car: 'torrent', text: 'New wipers, two years of warranty', papers: [keyOf(paper)] });
    const before = await filesIn(root);
    const refused = await call('undo', { key });
    assert.equal(refused.failed, true);
    assert.ok(refused.text.startsWith(`Another entry has the same paper by now (key ${second.key}), so nothing was taken back.`), refused.text);
    assert.deepEqual(await filesIn(root), before);
    await call('undo', { key: second.key });
    assert.equal((await call('undo', { key })).failed, false);
    assert.deepEqual(await entriesWith(root, keyOf(paper)), [key]);

    // Two entries from one invoice are fine if both were there before.
    await save(root, [{ ...entry(torrent, 'note', '2026-11-20', { text: 'Ask for the refund' }), papers: [paper.id] }]);
    await call('delete_entry', { key });
    assert.equal((await call('undo', { key })).failed, false);
    assert.equal((await entriesWith(root, keyOf(paper))).length, 2);
  });

  test('a paper of a newer version keeps what this one doesn’t know', async () => {
    const { root, call } = single[8]!;
    const paper = { ...paperOf(torrent.id, { name: 'new.jxl', type: 'image/jxl' }), stars: 5 };
    await savePaper(root, paper, 'a new kind of picture', 'jxl');
    const seen = await call('get_papers', { paper: keyOf(paper) });
    assert.deepEqual(seen.pictures, []);
    assert.ok(seen.text.includes(`${keyOf(paper)}.jxl`), seen.text);
    await call('change_paper', { paper: keyOf(paper), kept: true });
    const { at: _, ...rest } = paper;
    assert.deepEqual(await saved(root, torrent.id, keyOf(paper)), { ...rest, kept: true });
    assert.equal((await call('delete_entry', { key: keyOf(paper) })).failed, false);
    assert.ok(`${REMOVED}/${paper.id}.jxl` in (await filesIn(root)));
  });
});
