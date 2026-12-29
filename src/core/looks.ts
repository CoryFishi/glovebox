import { core } from './core.ts';
import type { CarRecord } from './records.ts';

/** How a car is drawn. The cars are typical ones of their kind, not copies of real models. */
export const BODIES: readonly ['suv', 'sedan', 'coupe', 'convertible', 'hatchback', 'wagon', 'pickup', 'minivan', 'van'] = core.constant('looks', 'BODIES');
export type Body = (typeof BODIES)[number];
/** `four` is four cylinders in a row, `six` a V6, `eight` a V8, `hybrid` a four with motor and battery. */
export type Engine = 'four' | 'six' | 'eight' | 'hybrid';
/** Engines that a body isn't drawn with. The picture then has the one that comes closest. */
export const POWERS: readonly ['three', 'four', 'straight-six', 'six', 'eight', 'diesel', 'hybrid', 'plug-in'] = core.constant('looks', 'POWERS');
export type Power = (typeof POWERS)[number];
export interface Looks {
  body: Body;
  /** The one in the picture. */
  engine: Engine;
  /** The one in the car, if the picture shows another. */
  power?: Power;
  /** As '#rrggbb'. */
  paint: string;
  /** Runs on electricity alone. It is drawn as a hybrid, or as whatever comes closest to one. */
  electric?: true;
}
/** What decides which parts it has. */
export type Kind = Pick<Looks, 'body' | 'engine' | 'electric' | 'power'>;
/** What moves it. */
export type Drive = Engine | 'diesel' | 'electric';
export const driveOf: ({ engine, electric, power }: Pick<Looks, 'engine' | 'electric' | 'power'>) => Drive = core.of('looks', 'driveOf');
/** What an owner can choose from. */
export const CHOICES: readonly ['three', 'four', 'straight-six', 'six', 'eight', 'diesel', 'hybrid', 'plug-in', 'electric'] = core.constant('looks', 'CHOICES');
export type Choice = (typeof CHOICES)[number];
export const choiceOf: ({ engine, electric, power }: Pick<Looks, 'engine' | 'electric' | 'power'>) => Choice = core.of('looks', 'choiceOf');
/** How a car with this engine is drawn. */
export const drawnAs: (body: Body, choice: Choice) => Pick<Looks, 'engine' | 'power' | 'electric'> = core.of('looks', 'drawnAs');
/** Only these are drawn, the most common one first. */
export const ENGINES: Record<Body, readonly Engine[]> = core.constant('looks', 'ENGINES');
interface Paint {
  name: string;
  color: string;
}
export const PAINTS: readonly Paint[] = core.constant('looks', 'PAINTS');
/** What the car most likely looks like, from its name alone. */
export const guessLooks: (name: string) => Looks = core.of('looks', 'guessLooks');
/** What the owner chose, or else a guess. Always one that can be drawn. */
export const looksOf: (car: Pick<CarRecord, 'name' | 'looks'>) => Looks = core.of('looks', 'looksOf');
