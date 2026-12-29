import type { Looks } from '../core/looks.ts';
import { placesOf, type Problem } from '../core/places.ts';
import type { Suggestion } from '../core/suggestions.ts';
import { keyOf, type Open } from './route.ts';
import type { Shown } from './shown.ts';
import type { Mark } from './stage/Stage.tsx';

/** What lights up in the car for suggestions and problems. Each id is that of the page it opens, see CarView. */

/** The page about a suggestion, if there is one. */
export function openOf({ about }: Suggestion): Open | undefined {
  switch (about.is) {
    case 'problem':
      return { is: 'problem', id: about.problem.id };
    case 'noticed':
      return { is: 'noticed', id: keyOf(about.entry) };
    case 'symptom':
      return { is: 'symptom', id: about.symptom };
    case 'job':
      return { is: 'job', id: about.job };
    case 'service': {
      const [main] = about.service.items;
      return main && { is: 'job', id: main.job.id };
    }
    default:
      return undefined;
  }
}

/** Amber, with the number of its row. */
export function urgentMarks(suggestions: Suggestion[], looks: Looks): Mark[] {
  const places = placesOf(looks);
  return suggestions.flatMap((suggestion, index): Mark[] => {
    const place = places.find(({ id }) => id === suggestion.places[0]);
    const open = openOf(suggestion);
    if (!suggestion.look || !place || !open) return [];
    return [{ id: `${open.is} ${open.id}`, parts: place.parts, label: place.name, number: String(index + 1), tone: 'look' }];
  });
}

/** The names of more jobs than this would hide the car. */
const MOST_JOBS = 3;

/** The jobs that come next, in white. */
export function jobMarks(suggestions: Suggestion[], looks: Looks): Mark[] {
  const places = placesOf(looks);
  return suggestions
    .flatMap(({ about, look }): Mark[] => {
      const [main] = about.is === 'service' ? about.service.items : [];
      if (look || !main) return [];
      const meant: readonly string[] = main.job.places;
      const parts = places.filter(({ id }) => meant.includes(id)).flatMap((place) => place.parts);
      return parts.length > 0 ? [{ id: `job ${main.job.id}`, parts, label: main.job.short, tone: 'neutral' }] : [];
    })
    .slice(0, MOST_JOBS);
}

/** The number a problem has everywhere: its place among all that needs a look today, or in the check-up it was found in. */
export function numberOf(problem: Problem, { index, problems }: Shown, suggestions: Suggestion[]): number {
  const place = index === 0 ? suggestions.findIndex(({ about }) => about.is === 'problem' && about.problem.id === problem.id) : -1;
  return (place >= 0 ? place : problems.indexOf(problem)) + 1;
}

export const problemMarks = (shown: Shown, suggestions: Suggestion[]): Mark[] =>
  shown.problems.flatMap((problem): Mark[] =>
    problem.main ? [{ id: `problem ${problem.id}`, parts: problem.main.parts, label: problem.main.name, number: String(numberOf(problem, shown, suggestions)), tone: 'look' }] : [],
  );
