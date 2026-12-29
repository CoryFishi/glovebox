import { core } from './core.ts';
import type { Care, Service } from './care.ts';
import type { Clues } from './clues.ts';
import type { Units } from './format.ts';
import type { JobId } from './jobs.ts';
import type { Looks } from './looks.ts';
import type { PlaceId, Problem } from './places.ts';
import type { CheckUp, Entry, NoticedEntry, Todo } from './records.ts';
import type { SymptomId } from './symptoms.ts';

/** What a good mechanic would say about this car today. */
export interface Suggestion {
  /** Another one when there is a new reason, so "Not now" only holds back what the owner has seen. */
  id: string;
  about: {
    is: 'problem';
    problem: Problem;
    clues: Clues;
  } | {
    is: 'noticed';
    entry: NoticedEntry;
  } | {
    is: 'symptom';
    symptom: SymptomId;
  } | {
    is: 'service';
    service: Service;
  }
  /** Jobs that nobody can date. */
  | {
    is: 'catch-up';
    jobs: JobId[];
  } | {
    is: 'job';
    job: JobId;
  } | {
    is: 'to-do';
    todo: Todo;
  }
  /** The whole shopping list, because five parts are one trip to the store. */
  | {
    is: 'shopping';
    todos: Todo[];
  } | {
    is: 'check-up';
  } | {
    is: 'mileage';
  } | {
    is: 'setup';
  };
  /** What to do or what is wrong, in a few words. */
  title: string;
  /** Why now, in one or two short sentences. */
  why: string;
  /** Something may be wrong. Everything else is only time for it. */
  look: boolean;
  /** They light up in the car. */
  places: readonly PlaceId[];
}
export interface Known {
  looks: Looks;
  /** Everything about the car, newest first. */
  entries: readonly Entry[];
  checkUps: readonly CheckUp[];
  /** What the newest check-up found. */
  problems: readonly Problem[];
  care: Care;
  units: Units;
  /** See `takesAdapter` in name.ts. */
  takesAdapter: boolean;
}
/** Whether what is wrong could come from there. */
export const suspects: ({ about, places }: Suggestion, place: PlaceId | string) => boolean = core.of('suggestions', 'suspects');
