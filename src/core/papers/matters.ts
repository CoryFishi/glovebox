import { core } from '../core.ts';
import { papers } from '../papers.ts';
import type { Units } from '../format.ts';
import type { CarNow } from '../now.ts';
import type { GloveboxRecord } from '../records.ts';
import type { About, Listed, Visit, Written } from './paper.ts';
import type { ReadIn } from './stack.ts';
import type { WhichCar } from './which-car.ts';

/** Makes out what a file is about, and which cars. One PDF can have the receipts of two cars, and one spreadsheet a whole fleet. */
export type Matter = 
/** Its pages are counted through all of the files that belong together. `nth`: how many others come before it on each of them, if any do. */
{
  is: 'visit';
  visit: Visit;
  nth?: readonly number[];
}
/** What a spreadsheet or a printed history says about one car. `name` is what it calls the car, and `left` has the lines that nobody could make sense of. */
| {
  is: 'list';
  listed: readonly Listed[];
  name: string | undefined;
  left: readonly Written[];
};
/** What the log and the owner's settings say about papers in general. `language` is one such as 'en-US'. */
export const aboutFor: (records: readonly GloveboxRecord[], units: Units, today: string, language: string) => About = core.of('papers/matters', 'aboutFor');
/** `files` is a single one, or the photos of one invoice. If nobody can tell what it is, that is what it says. */
export const mattersIn: (files: readonly ReadIn[], about: About, cars: readonly CarNow[]) => Matter[] = papers.of('papers/matters', 'mattersIn');
/** The car of each of them. `name` is what the file was called, and `inView` the car on whose page it came in. */
export const carsOf: (matters: readonly Matter[], cars: readonly CarNow[], { name, inView }?: {
  name?: string | undefined;
  inView?: string | undefined;
}) => (CarNow | WhichCar)[] = papers.of('papers/matters', 'carsOf');
/** What on a paper can be about the car that it lies with. */
export const meantFor: (matters: readonly Matter[], now: CarNow) => Matter[] = papers.of('papers/matters', 'meantFor');
