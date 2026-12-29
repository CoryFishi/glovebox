import { core } from './core.ts';
import { demoLink as link } from './live-core.ts';
import type { Link } from './elm.ts';
import type { GloveboxRecord } from './records.ts';

export const demoRecords: (now?: Date) => Promise<GloveboxRecord[]> = core.of('demo', 'demoRecords');
/** The car as it was at its last visit, slow enough to watch. */
export const demoLink: (id: string) => Link = link;
