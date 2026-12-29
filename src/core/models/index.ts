import { civicHybrid } from './honda-civic-hybrid-2026.ts';
import type { Fact, Model } from './model.ts';
import { torrent } from './pontiac-torrent-2008.ts';
import type { JobId } from '../jobs.ts';

export type * from './model.ts';

/** Every car whose manual somebody has gone through. To add one, copy a file and check each line against the manual. */
export const MODELS: readonly Model[] = [torrent, civicHybrid];

const wordsOf = (name: string) => name.toLowerCase().split(/[^a-z0-9]+/);

/** The model of a car, from its name alone. */
export function modelOf(name: string): Model | null {
  const words = wordsOf(name);
  return MODELS.find((model) => fits(model, words) && model.years.some((year) => words.includes(String(year)))) ?? null;
}

/** A model that would fit if the name had its year. */
export function nearlyModelOf(name: string): Model | null {
  const words = wordsOf(name);
  if (words.some((word) => /^(19|20)\d\d$/.test(word))) return null;
  return MODELS.find((model) => fits(model, words)) ?? null;
}

const fits = (model: Model, words: string[]) => model.words.every((word) => words.includes(word));

/** What to buy and what to set for a job. As long as the engine isn't known, both are named. */
export function factsOf(model: Model | null, job: JobId, engine: string | undefined): Fact[] {
  const known = model?.engines.some(({ id }) => id === engine);
  return (model?.facts[job] ?? [])
    .filter((fact) => !fact.engine || !known || fact.engine === engine)
    .map((fact) => {
      const which = known ? undefined : model?.engines.find(({ id }) => id === fact.engine)?.name;
      const only = [fact.drive && 'all-wheel drive only', which].filter(Boolean);
      return only.length > 0 ? { ...fact, name: [fact.name, ...only].join(', ') } : fact;
    });
}

/** How to set the car's own reminder back, for the jobs that it counts by themselves. What only comes along with the oil has none of its own. */
export function resetOf(job: string, model: Model | null): string[] | null {
  const own = model?.display.codes.filter(({ jobs }) => (jobs as string[]).includes(job)) ?? [];
  return own.some(({ jobs }) => job === 'oil' || !jobs.includes('oil')) ? (model?.display.reset ?? null) : null;
}
