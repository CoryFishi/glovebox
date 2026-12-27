#!/usr/bin/env node
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import * as z from 'zod';
import { headlineOf } from '../core/compare.ts';
import { formatMoment, unitsFor } from '../core/format.ts';
import { carsIn, checkUpsOf, notesOf, type CarRecord } from '../core/records.ts';
import { carReport, checkUpText } from '../core/report.ts';
import { addNote, readFolder } from './folder.ts';

/**
 * Lets Claude read the check-ups in a Glovebox folder. The folder is the first
 * argument, or else the one this file is in. It never talks to a car.
 */
const root = resolve(process.argv[2] ?? dirname(fileURLToPath(import.meta.url)));
const units = unitsFor(Intl.DateTimeFormat().resolvedOptions().locale);

const server = new McpServer(
  { name: 'glovebox', version: '0.1.0' },
  {
    instructions:
      "Glovebox keeps check-ups of the user's cars, read over the OBD-II port. Start with list_cars, then get_car_history. " +
      "It can't read from a car right now: for fresh data, ask the user to run a check-up in Glovebox and save it to the same folder. " +
      "It only sees engine and emissions data, never airbag, brake or body faults. Save what was found or repaired with add_note, so it isn't lost.",
  },
);

const car = z.string().describe('The car, as its name or part of it, such as "Torrent"');
const number = z.number().int().min(1).describe('1 is the latest check-up, 2 the one before it, and so on, as numbered in get_car_history');
const readOnly = { readOnlyHint: true, openWorldHint: false };

const text = (content: string) => ({ content: [{ type: 'text' as const, text: content }] });
const count = (amount: number, one: string) => `${amount} ${one}${amount === 1 ? '' : 's'}`;

async function load() {
  const { records, unreadable } = await readFolder(root).catch((error: unknown) => {
    throw new Error(`The Glovebox folder ${root} can't be read: ${error instanceof Error ? error.message : String(error)}`);
  });
  return { records, unreadable, cars: carsIn(records) };
}

async function findCar(wanted: string) {
  const { records, cars } = await load();
  const words = wanted.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const matches = cars.filter(({ id, name }) => id === wanted || words.every((word) => name.toLowerCase().includes(word)));
  const [match] = matches;
  const names = (list: CarRecord[]) => list.map(({ name }) => name).join(', ') || 'none yet';
  if (!match) throw new Error(`There is no car called "${wanted}" in ${root}. Cars: ${names(cars)}.`);
  if (matches.length > 1) throw new Error(`"${wanted}" fits several cars: ${names(matches)}. Use the full name.`);
  return { car: match, checkUps: checkUpsOf(records, match.id), notes: notesOf(records, match.id) };
}

server.registerTool(
  'list_cars',
  {
    title: 'List cars',
    description: 'Lists every car with its number of check-ups and the result of the latest one.',
    annotations: readOnly,
  },
  async () => {
    const { records, unreadable, cars } = await load();
    const lines = cars.map(({ id, name, pretend }) => {
      const checkUps = checkUpsOf(records, id);
      const [latest, ...earlier] = checkUps;
      const state = latest ? `${count(checkUps.length, 'check-up')}, latest ${formatMoment(latest.at)}: ${headlineOf(latest, earlier, units).text}` : 'no check-ups yet';
      return `- ${name}${pretend ? ' (pretend car)' : ''}: ${state}`;
    });
    if (lines.length === 0) lines.push(`No cars in ${root} yet. In Glovebox, open "Your data", press "Choose a folder" and pick this one.`);
    if (unreadable > 0) lines.push(`${count(unreadable, 'file')} could not be read as Glovebox records.`);
    return text(lines.join('\n'));
  },
);

server.registerTool(
  'get_car_history',
  {
    title: "Get a car's history",
    description:
      'The best start for any question about a car: the latest check-up in full, what changed, a table of up to 8 check-ups side by side, and all notes.',
    inputSchema: { car },
    annotations: readOnly,
  },
  async (input) => {
    const found = await findCar(input.car);
    return text(carReport(found.car, found.checkUps, found.notes, units));
  },
);

server.registerTool(
  'get_check_up',
  {
    title: 'Get one check-up',
    description: "One check-up in full, compared with the ones before it. The raw conversation with the car is only useful to find a bug in Glovebox or to look at something Glovebox doesn't decode.",
    inputSchema: { car, number: number.default(1), include_raw: z.boolean().default(false).describe('Add the raw conversation with the car') },
    annotations: readOnly,
  },
  async (input) => {
    const { checkUps } = await findCar(input.car);
    const checkUp = checkUps[input.number - 1];
    if (!checkUp) throw new Error(`This car has ${count(checkUps.length, 'check-up')}, so there is no number ${input.number}.`);
    const raw = input.include_raw ? `\n\nRaw conversation:\n${checkUp.log.join('\n')}` : '';
    return text(checkUpText(checkUp, checkUps.slice(input.number), units) + raw);
  },
);

server.registerTool(
  'compare_check_ups',
  {
    title: 'Compare two check-ups',
    description: 'Compares any two check-ups of a car, for example before and after a repair, without the ones in between.',
    inputSchema: { car, newer: number, older: number },
    annotations: readOnly,
  },
  async (input) => {
    const found = await findCar(input.car);
    const pair = [input.newer, input.older].sort((a, b) => a - b).map((index) => found.checkUps[index - 1]);
    const [newer, older] = pair;
    if (!newer || !older || newer === older) throw new Error(`Choose two different numbers from 1 to ${found.checkUps.length}.`);
    return text(carReport(found.car, [newer, older], [], units));
  },
);

server.registerTool(
  'add_note',
  {
    title: 'Add a note',
    description: "Saves a note in the car's history, such as a repair, a symptom or a conclusion worth remembering. Only for things the user said or agreed to keep.",
    inputSchema: { car, text: z.string().trim().min(1).max(2000) },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  async (input) => {
    const found = await findCar(input.car);
    await addNote(root, found.car.id, input.text);
    return text(`Saved to the history of the ${found.car.name}.`);
  },
);

await server.connect(new StdioServerTransport());
