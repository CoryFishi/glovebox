import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { basename } from 'node:path';
import { entryLine } from '../core/for-claude.ts';
import type { Units } from '../core/format.ts';
import { openWithoutIts } from '../core/papers/moving.ts';
import { stackOf } from '../core/papers/stack.ts';
import { INBOX, isInbox, papersIn, type Entry, type Paper } from '../core/records.ts';
import { listed } from '../core/words.ts';
import { answer, carsNow, effectsText, effectText, lineOf, paragraphs } from './answers.ts';
import { isOpenToClaude, writtenEntry } from './correcting.ts';
import { aboutEntry, calledIn, entriesFrom, paperKeys } from './filled-in.ts';
import { keyOf } from './finding.ts';
import type { Found, Garage, Tell } from './garage.ts';
import { CAR, REPLACES, text } from './inputs.ts';
import { isAside } from './paper-files.ts';
import { aboutIn, carOf, carWith, keysAt, meantBy } from './papers.ts';
import type { Pen, Step } from './pen.ts';
import { reopen, settledText } from './settling.ts';

/** The tools that take something out of the folder again. */

export function registerTakingBack(server: McpServer, garage: Garage): void {
  const { units } = garage;

  server.registerTool(
    'delete_entry',
    {
      title: 'Delete an entry or a paper',
      description:
        'Deletes an entry that Claude logged or that Glovebox filled in from a paper, because it is wrong or the owner doesn’t want it. To correct it, use change_entry instead. Its paper stays and waits for another entry, and a problem that it fixed is open again. The owner’s own entries can only be deleted in Glovebox. ' +
        'Also deletes a paper without an entry or a file in the inbox, but only if the owner says so or if there is another one just like it. Returns what was deleted.',
      inputSchema: { ...CAR, key: text(1000).describe('The key of the entry or the paper, or the name of a file in the inbox') },
      annotations: REPLACES,
    },
    async ({ car, key }) => answer(await garage.write(carWith(car, key), (now, pen) => deleteOne(key, now, pen, garage))),
  );

  server.registerTool(
    'undo',
    {
      title: 'Take back a change',
      description:
        'Takes back the last call that wrote something with this key, together with everything else that call changed, such as a problem it closed or a paper it filed. Use it when the owner didn’t want it after all, also for what has no other way back: a cause ruled out, a problem closed, a to-do ticked off, a paper deleted or moved, a change to the care plan. ' +
        'Using it again takes back the call before that. It only reaches back to when this server was started, which is usually the beginning of this conversation.',
      inputSchema: { key: text(1000).describe('The key from the answer of the call, such as “20261227T101112Z-work”, or “plan” for the care plan. For a file from the inbox, its name.') },
      annotations: REPLACES,
    },
    async ({ key }) => {
      const undone = await garage.undo(key.trim());
      if (!undone) throw new Error(`Nothing with the key ${key} was written since this server was started, so there is nothing to take back. delete_entry removes older entries that Claude logged.`);
      const { before, after, steps } = undone;
      const lines = steps.flatMap((step) => stepText(step, before, after, units) || []);
      const effects = effectsText(before, after, units, steps.flatMap((step) => [step.before, step.after]));
      return answer(paragraphs(`Taken back:\n${lines.map((line) => `- ${line}`).join('\n')}`, effects, garage.isCopied && steps.some((step) => step.before && !step.after) && COPIED));
    },
  );
}

const COPIED = 'If Glovebox is open in a browser, it may have a copy of this already and bring it back. Then the owner has to delete it there.';

async function deleteOne(key: string, now: Found, pen: Pen, { units, isCopied }: Garage): Promise<Tell> {
  const isEntry = now.entries.some((one) => [keyOf(one), one.id].includes(key.trim()));
  const meant = isEntry ? null : await meantBy(key, now).catch(() => null);
  if (meant?.is === 'paper') return deletePaper(meant.paper, now, pen, units, isCopied);
  if (meant?.is === 'file') {
    if (!meant.from) throw new Error('This file isn’t in Glovebox, so it stays where it is.');
    const name = meant.from.slice(INBOX.length + 1);
    await pen.drop(name);
    return () => `Took “${name}” out of the inbox. If that was wrong, undo with this name brings it back.`;
  }
  const entry = writtenEntry(key, now, 'delete');
  if (!isOpenToClaude(entry, now)) throw new Error('The owner wrote this entry, so only they can delete it, in Glovebox.');
  const open = openWithoutIts(entry, now, aboutIn(now, units));
  await pen.remove(entry);
  for (const paper of now.papers) if (open.has(paper.id)) await pen.change(paper, { open: open.get(paper.id) });
  const changes = await reopen([entry], now.entries.filter((one) => one !== entry), now, pen);
  return (after) => paragraphs(`Deleted:\n- ${entryLine(entry, now, units)}`, waitsText(entry, now, after), settledText(changes), effectText(now, after, units, entry.kind === 'work' ? entry.jobs : []), isCopied && COPIED);
}

/** The papers of an entry that is gone. Of several receipts in a file, only the one that it was about. */
function waitsText(entry: Entry, before: Found, { waiting }: Found): string | false {
  const its = waiting.filter(({ id }) => papersIn(entry).includes(id));
  const parts = its.flatMap((paper) => {
    const had = before.papers.find(({ id }) => id === paper.id)?.open ?? [];
    return paper.open ? keysAt(paper, paper.open.filter((place) => !had.includes(place))) : [];
  });
  if (parts.length > 0) return `The receipt that it was made from has no entry now: ${listed(parts)}. If the owner doesn’t want it either, keep it without an entry with change_paper.`;
  return its.length > 0 && `Its ${paperKeys(entry)} ${its.length > 1 ? 'are' : 'is'} still there and has no entry now. If the owner doesn’t want it either, delete it by its key as well.`;
}

async function deletePaper(paper: Paper, now: Found, pen: Pen, units: Units, isCopied: boolean): Promise<Tell> {
  const its = carsNow(paper.car, now, units);
  const entries = entriesFrom(paper, its);
  if (entries.length > 0) {
    throw new Error(`Nothing was deleted, because this paper is behind something in the log:\n${entries.slice(0, 5).map((entry) => `- ${entryLine(entry, its, units)} (${aboutEntry(entry, its)})`).join('\n')}\nIf that is wrong as well, delete it first. If only the paper doesn’t belong there, take it off with change_entry (clear: papers).`);
  }
  const others = stackOf(paper, its.papers).filter(({ id }) => id !== paper.id).map(keyOf);
  await pen.remove(paper);
  return () => paragraphs(`Deleted the paper ${calledIn(paper)}. If that was wrong, undo with this key brings it back.`, others.length > 0 && `Its other pages are papers of their own and still there: ${listed(others)}.`, isCopied && COPIED);
}

/** What taking back one step did. Nothing to say about the new copy of a paper that is back with its old car. */
function stepText({ before, after: now, file }: Step, was: Found, is: Found, units: Units): string | false {
  const record = now ?? before;
  if (!record) return `“${basename(file!.to)}” is back in the inbox`;
  if (record.kind === 'plan') return now ? 'The care plan is as it was before' : 'What was decided about the care plan is gone, so it goes by the manual again';
  if (record.kind !== 'paper') return now ? `${before ? 'As it was before' : 'Back in the log'}: ${lineOf(record, carsNow(record.car, is, units), units)}` : `No longer in the log: ${entryLine(record, carsNow(record.car, was, units), units)}`;
  if (now) return `The paper ${calledIn(record)} is ${before ? 'as it was before' : `back with the ${carOf(record, is)?.name ?? record.car}`}`;
  if (file && isInbox(file.to.split('/')[0]!)) return `“${basename(file.to)}” is back in the inbox`;
  return (!file || isAside(file.to)) && `The paper ${calledIn(record)} is gone again. The file it was copied from is still where it was`;
}
