import { core } from '../core.ts';
import type { Fact, Model } from './model.ts';
import type { JobId } from '../jobs.ts';
export type * from './model.ts';

/** Every car whose manual somebody has gone through. To add one, copy a file and check each line against the manual. */
export const MODELS: readonly Model[] = core.constant('models/index', 'MODELS');
/** The model of a car, from its name alone. */
export const modelOf: (name: string) => Model | null = core.of('models/index', 'modelOf');
/** A model that would fit if the name had its year. */
export const nearlyModelOf: (name: string) => Model | null = core.of('models/index', 'nearlyModelOf');
/** What to buy and what to set for a job. As long as the engine isn't known, both are named. */
export const factsOf: (model: Model | null, job: JobId, engine: string | undefined) => Fact[] = core.of('models/index', 'factsOf');
/** How to set the car's own reminder back, for the jobs that it counts by themselves. What only comes along with the oil has none of its own. */
export const resetOf: (job: string, model: Model | null) => string[] | null = core.of('models/index', 'resetOf');
