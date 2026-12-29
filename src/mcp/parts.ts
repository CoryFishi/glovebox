import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod';
import { fitsOf, isNone, valuesOf } from '../core/finder/fits.ts';
import { partsText, partText } from '../core/finder/for-claude.ts';
import { allIn, itemOf, newItems, onList, supplyNamed } from '../core/finder/list.ts';
import { findSupplies, suppliesFor, supplyOf, type Supply } from '../core/finder/supplies.ts';
import { entryLine } from '../core/for-claude.ts';
import type { Units } from '../core/format.ts';
import type { CarNow } from '../core/now.ts';
import type { Todo } from '../core/records.ts';
import { listed, lower } from '../core/words.ts';
import { answer, effectText, paragraphs, savedText } from './answers.ts';
import { keyOf } from './finding.ts';
import type { Found, Garage, Tell } from './garage.ts';
import { ADDS, CAR, check, JOB, LOOKS, text, type Maybe } from './inputs.ts';
import type { Pen } from './pen.ts';

/** The tools for parts: which one fits, where to get it, and the shopping list. */

export function registerParts(server: McpServer, garage: Garage): void {
  const { units } = garage;

  server.registerTool(
    'get_parts',
    {
      title: 'Find the part that fits',
      description:
        'Tells which parts fit a car and where to get them. Without part, it returns the shopping list, what the jobs that are due take, everything that is known to fit, and what was put in last time. ' +
        'With part, it returns that one in full: what fits and who says so, what to check before paying, and for each store the address of its own search with the car filled in. ' +
        'Use it before you name any part number, because one from memory may be for another engine or year. Where nobody has written down what fits, say so as well. ' +
        'Glovebox knows no prices. If the owner wants to compare them, open those addresses if you can, and give each price with its store and the day you saw it. Where a store doesn’t let you in, give the owner its address instead. Paying is always up to them.',
      inputSchema: { ...CAR, part: text(200).optional().describe('Only this part: its name, its number or whatever the owner calls it, such as “oil filter”') },
      annotations: LOOKS,
    },
    async ({ car, part }) => {
      const now = await garage.find(car);
      return answer(part ? partText(part, now, units) : `# Parts for the ${now.car.name}\n\n${partsText(now, units)}`);
    },
  );

  server.registerTool(
    'add_to_shopping_list',
    {
      title: 'Put a part on the shopping list',
      description:
        'Puts something to buy on the car’s shopping list, which the owner takes along to the store. Glovebox adds by itself what fits, if it knows that. Only for what the owner wants to buy. ' +
        'It is ticked off by the receipt for it, by log_work for the job it was bought for, or by finish_to_do. Returns the item and its key.',
      inputSchema: {
        ...CAR,
        part: text(100).describe('Its name as in get_parts, or what the owner calls it'),
        fits: text(200).optional().describe('What the store has to be asked for, such as “WIX 51040”, instead of what Glovebox would add. Only if the owner wants this one, or if get_parts doesn’t know what fits and you found it in a source you can name to them.'),
        job: JOB.optional().describe('The job it is for, if there is one'),
      },
      annotations: ADDS,
    },
    async ({ car, ...input }) => answer(await garage.write(car, (now, pen) => addPart(input, now, pen, units))),
  );
}

interface PartInput {
  part: string;
  fits?: Maybe<string>;
  job?: Maybe<z.infer<typeof JOB>>;
}

async function addPart({ part, fits, job }: PartInput, now: Found, pen: Pen, units: Units): Promise<Tell> {
  check({ jobs: job ? [job] : [] }, now, units);
  const wanted = meantBy(part, now, units);
  const known = onList(wanted, now);
  if (known) return (after) => `This is on the shopping list already, so nothing was saved:\n- ${entryLine(known, after, units)}\nKey: ${keyOf(known)}`;
  const [item] = newItems([{ wanted, job }], now, units);
  const name = typeof wanted === 'string' ? part : lower(wanted.name);
  const entry = await pen.add('to-do', { text: fits ? `Buy ${name} (${fits})` : item!.text, job: item!.job, buy: { ...item!.buy, ...(fits && { fits }) } });
  return (after) => paragraphs(savedText(entry, after, units), effectText(now, after, units));
}

/** One of the parts Glovebox knows, if the words can only mean that one. Otherwise they stand on the list as they are. */
function meantBy(words: string, now: CarNow, units: Units): Supply | string {
  const { looks, care } = now;
  const exact = supplyOf(words) ?? supplyNamed(words);
  const found = exact ? [exact] : findSupplies(words, looks, (supply) => valuesOf(supply, care)).filter((supply) => allIn(words, [supply.name, ...(supply.words ?? []), ...valuesOf(supply, care)].join(' ')));
  const [supply, ...others] = found;
  if (!supply) return words;
  if (others.length > 0) throw new Error(`“${words}” can mean several parts, so say which one: ${found.map(({ name }) => lower(name)).join(', ')}.`);
  if (!suppliesFor(looks).includes(supply)) throw new Error(`Glovebox has no such part for this car: ${lower(supply.name)}. It goes by the body and the engine that the owner chose, or else by the car’s name.`);
  if (isNone(fitsOf(supply, care))) throw new Error(`This car doesn’t take that, so nothing was saved.\n${partText(supply.id, now, units)}`);
  return supply;
}

/** 'Ticked off on the shopping list: oil filter and engine oil.' */
export const boughtText = (items: readonly Todo[], now: CarNow, units: Units): string | false =>
  items.length > 0 && `Ticked off on the shopping list: ${listed(items.map((todo) => lower(itemOf(todo, now, units).name)))}.`;
