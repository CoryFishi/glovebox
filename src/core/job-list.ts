import { core } from './core.ts';
import type { About, JobId } from './jobs.ts';

/** The content of jobs.ts, group by group. Distances are in kilometers, but round in miles. */
export const JOBS: Record<JobId, About> = core.constant('job-list', 'JOBS');
