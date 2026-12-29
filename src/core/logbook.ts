import { core } from './core.ts';
import type { Units } from './format.ts';
import type { Model } from './models/index.ts';
import type { PlaceId } from './places.ts';
import type { Asked, Entry, NoticedEntry, Paper, Work } from './records.ts';

/** What the log says, in words. The page, the report and the connector all take them from here. */
type Visit = Pick<Work, 'title' | 'jobs' | 'text'>;
/** Everything that was done in one visit, the owner's words first. */
export const doneIn: ({ title, jobs }: Visit) => string[] = core.of('logbook', 'doneIn');
/** 'Oil and filter changed, tires rotated' */
export const titleOf: (work: Visit) => string = core.of('logbook', 'titleOf');
/** For the middle of a sentence: '“Spark plugs replaced” and 5 more'. What was done in one of these places speaks for the rest. */
export const shortly: (work: Visit, near?: readonly PlaceId[]) => string = core.of('logbook', 'shortly');
/** 'Squeals when braking', or what the owner wrote. */
export const nameOf: ({ symptom, text }: Pick<NoticedEntry, 'symptom' | 'text'>) => string = core.of('logbook', 'nameOf');
/** 'Asked for service: B and 1' */
export const askedText: ({ codes }: Pick<Asked, 'codes'>, model: Model | null) => string = core.of('logbook', 'askedText');
/** One line for any entry but a check-up, which has more to say. */
export const entryText: (entry: Entry, units: Units, model: Model | null) => string = core.of('logbook', 'entryText');
/** 'receipt', '2 receipts' or, for a spreadsheet, 'file' */
export const papersText: (papers: readonly Pick<Paper, 'type'>[]) => string = core.of('logbook', 'papersText');
/** 'The day wasn’t clear. The mileage and the cost aren’t certain, so they’re left out.' Empty if everything on its paper was clear. */
export const unsureText: (entry: Entry) => string = core.of('logbook', 'unsureText');
/** Where in the car an entry was about. */
export const placesIn: (entry: Entry) => PlaceId[] = core.of('logbook', 'placesIn');
/** What the owner noticed and that still goes on, newest first. */
export const openNoticed: (entries: readonly Entry[]) => NoticedEntry[] = core.of('logbook', 'openNoticed');
/** 'on Aug 28', or 'in 2019' if nobody knows it better. */
export const onDay: (day: string) => string = core.of('logbook', 'onDay');
/** '3 days ago', 'yesterday', '5 weeks ago' */
export const agoText: (day: string, today: string) => string = core.of('logbook', 'agoText');
