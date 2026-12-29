import { demoLink as link } from './live-core.ts';
import type { Link } from './elm.ts';
import { more } from './more.ts';
import type { GloveboxRecord } from './records.ts';

export const demoRecords: (now?: Date) => Promise<GloveboxRecord[]> = more.later('demo', 'demoRecords');
/** The car as it was at its last visit, slow enough to watch. The page has to load `more` before. */
export const demoLink: (id: string) => Link = link;
