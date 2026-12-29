import type { StageProps } from './Stage.tsx';

const BODY = {
  suv: 'an SUV', sedan: 'a sedan', coupe: 'a coupe', convertible: 'a convertible', hatchback: 'a hatchback', wagon: 'a wagon', pickup: 'a pickup', minivan: 'a minivan', van: 'a van',
};

const list = (words: string[]): string => (words.length < 2 ? words.join() : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

/** The picture in words, for those who can't see it. */
export function describe({ cars, current, inside, marks }: Pick<StageProps, 'cars' | 'current' | 'inside' | 'marks'>): string {
  if (cars.length === 0) return 'An empty garage bay.';
  const car = cars.find(({ id }) => id === current);
  if (!car) {
    const needing = cars.filter(({ needsLook }) => needsLook).map(({ name }) => name);
    const all = `${cars.length === 1 ? 'Your car' : 'Your cars'} side by side: ${list(cars.map(({ name }) => name))}.`;
    return needing.length > 0 ? `${all} ${needing.length === 1 ? 'Needs a look' : 'Need a look'}: ${list(needing)}.` : all;
  }
  const said = (tone: 'look' | 'neutral') => marks.filter((mark) => mark.tone === tone).map(({ label, number }) => (number ? `${number}, ${label}` : label));
  const [look, others] = [said('look'), said('neutral')];
  return [
    `${car.name}, ${BODY[car.looks.body]} in 3D, ${inside ? 'with its body made of glass' : 'seen from outside'}.`,
    look.length > 0 && `Needs a look: ${look.join('; ')}.`,
    others.length > 0 && `Marked: ${others.join('; ')}.`,
  ]
    .filter(Boolean)
    .join(' ');
}
