import { papers } from '../papers.ts';

/** Whether nobody but the customer needs to read it. */
export const isPrivate: (text: string) => boolean = papers.of('papers/visit-private', 'isPrivate');
