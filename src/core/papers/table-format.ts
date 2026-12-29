import { papers } from '../papers.ts';

/** A number as this format shows it. A day comes as '2026-12-27', whatever the format makes of it. */
export const shownAs: (format: string, value: number, from1904?: boolean) => string = papers.of('papers/table-format', 'shownAs');
