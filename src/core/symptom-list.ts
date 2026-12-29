import { core } from './core.ts';
import type { About, SymptomId } from './symptoms.ts';

/** The content of symptoms.ts, group by group, the most common first. */
export const SYMPTOMS: Record<SymptomId, About> = core.constant('symptom-list', 'SYMPTOMS');
