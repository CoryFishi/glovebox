import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod';
import { formatOn } from '../core/days.ts';
import { formatDistance, formatEconomy, type Units } from '../core/format.ts';
import { economyOf } from '../core/fuel.ts';
import type { CarNow } from '../core/now.ts';
import { only, type Fuel } from '../core/records.ts';
import { answer, effectText, paragraphs, samePaper, savedText, thereAlready } from './answers.ts';
import type { Found, Garage, Tell } from './garage.ts';
import { ADDS, CAR, check, CONFIRMED, COST, DAY, kmOf, litersOf, ODOMETER, PAPERS, text, type Confirmed, type Distance, type Maybe, type Papered } from './inputs.ts';
import { attachText, keepAll, papersFor, twinFrom } from './papers.ts';
import type { Pen } from './pen.ts';

/** The tools for what comes from the pump and from the odometer. */

export function registerFuel(server: McpServer, garage: Garage): void {
  const { units } = garage;

  server.registerTool(
    'log_fuel',
    {
      title: 'Log a fill-up',
      description:
        'Writes down that the car got fuel, from what the owner or a receipt says. With the mileage and a full tank, Glovebox can tell the fuel economy from one full tank to the next. Returns the entry, its key and the fuel economy, or why it can’t be told.',
      inputSchema: {
        ...CAR,
        on: DAY.optional().describe('The day, as 2026-12-27. Without it, today counts.'),
        gallons: z.number().positive().max(200).optional().describe('US gallons'),
        liters: z.number().positive().max(700).optional().describe('The same in liters, instead of gallons'),
        full: z.boolean().describe('Whether the tank was filled to the top. No receipt says that, so ask, once for all of them. false if nobody knows.'),
        ...ODOMETER,
        cost: COST.optional().describe('The total, not the price of one gallon or liter'),
        text: text(500).optional().describe('Anything else, such as the station or the kind of fuel'),
        ...PAPERS,
        ...CONFIRMED,
      },
      annotations: ADDS,
    },
    async ({ car, ...input }) => answer(await garage.write(car, (now, pen) => logFuel(input, now, pen, units))),
  );

  server.registerTool(
    'log_mileage',
    {
      title: 'Log the mileage',
      description:
        'Writes down what the odometer shows. Use it when the owner mentions the mileage by itself, because most of the care plan goes by it. Work, problems and fill-ups take the mileage along, so it isn’t needed in addition to those.',
      inputSchema: { ...CAR, ...ODOMETER, on: DAY.optional().describe('The day it was read, as 2026-12-27. Without it, today counts.'), ...PAPERS, ...CONFIRMED },
      annotations: ADDS,
    },
    async ({ car, ...input }) => answer(await garage.write(car, (now, pen) => logMileage(input, now, pen, units))),
  );
}

interface FuelInput extends Distance, Confirmed, Papered, Pick<Fuel, 'full' | 'cost' | 'text'> {
  on?: Maybe<string>;
  gallons?: Maybe<number>;
  liters?: Maybe<number>;
}

/** Liters. Two fill-ups of one day this close together are the same one. */
const SAME_FILL = 0.5;

export const sameFill = ({ on, liters }: Pick<Fuel, 'on' | 'liters'>, { entries }: CarNow): Fuel | undefined => only(entries, 'fuel').find((fill) => fill.on === on && Math.abs(fill.liters - liters) < SAME_FILL);

async function logFuel({ full, cost, text: words, owner_confirmed, ...input }: FuelInput, now: Found, pen: Pen, units: Units): Promise<Tell> {
  const filled = { on: input.on ?? now.care.today, odometer: kmOf(input) };
  const liters = litersOf(input);
  if (liters === undefined) throw new Error('Give how much fuel it was, in gallons or in liters.');
  check(filled, now, units, owner_confirmed);
  const behind = await papersFor(input.papers, { kind: 'fuel', ...filled, cost }, now, units);
  const same = twinFrom(behind, filled.on, only(now.entries, 'fuel'));
  if (same && !owner_confirmed) throw samePaper(same, now, units);
  const twin = sameFill({ on: filled.on, liters }, now);
  if (twin && !owner_confirmed) {
    throw thereAlready('the log already has this fill-up', twin, now, units, attachText(behind), 'If the owner says that there were two, call this again with owner_confirmed.');
  }
  const entry = await pen.add('fuel', { ...filled, liters, full, cost, text: words, papers: await keepAll(behind, pen) });
  return (after) => paragraphs(savedText(entry, after, units, behind), economyText(now, entry, units), effectText(now, after, units));
}

function economyText({ entries }: CarNow, fill: Fuel, units: Units): string {
  if (!fill.full) return 'The fuel economy can only be told from one full tank to the next, so this counts along with the next full one.';
  if (fill.odometer === undefined) return 'Without the mileage, the fuel economy can’t be told from this one.';
  const economy = economyOf(entries, { ...fill, odometer: fill.odometer });
  switch (economy.is) {
    case 'told': {
      const { leg: { use, km }, before, isFar } = economy;
      return [
        `Fuel economy since the last full tank: ${formatEconomy(use, units)} over ${formatDistance(km, units)}.`,
        before !== null && `On average, it was ${formatEconomy(before, units)} before.`,
        isFar && 'That is far apart, so a number may be wrong. Ask the owner to look again.',
      ].filter(Boolean).join(' ');
    }
    case 'first': return 'This is the first full tank with a mileage, so the fuel economy can be told from the next one on.';
    case 'short': return `It is only ${formatDistance(economy.km, units)} since the last full tank, too little to tell the fuel economy.`;
    case 'backwards': return 'The mileage is lower than at the last full tank, so the fuel economy can’t be told.';
    default: return `The fuel economy can’t be told, because a number may be wrong or a fill-up is missing${economy.is === 'odd' ? `: it would be ${formatEconomy(economy.use, units)} since the last full tank, which no car does` : ''}. Ask the owner.`;
  }
}

async function logMileage({ on, owner_confirmed, papers, ...distance }: Distance & Confirmed & Papered & { on?: Maybe<string> }, now: Found, pen: Pen, units: Units): Promise<Tell> {
  const read = { on: on ?? now.care.today, odometer: kmOf(distance) };
  const { odometer } = read;
  if (odometer === undefined) throw new Error('Give what the odometer shows, in miles or in km.');
  check(read, now, units, owner_confirmed);
  const behind = await papersFor(papers, { kind: 'mileage', ...read }, now, units);
  if (behind.length === 0 && now.care.mileage.stands.some((stand) => stand.on === read.on && Math.abs(stand.km - odometer) < 1)) {
    return () => `The log already has ${formatDistance(odometer, units)} on ${formatOn(read.on)}, so nothing was saved.`;
  }
  const entry = await pen.add('mileage', { on: read.on, odometer, papers: await keepAll(behind, pen) });
  return (after) => paragraphs(savedText(entry, after, units, behind), effectText(now, after, units));
}
