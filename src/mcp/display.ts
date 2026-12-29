import { quoted } from '../core/for-claude.ts';
import type { Model } from '../core/models/index.ts';
import { lower } from '../core/words.ts';

/** What the car's own display shows when it asks for service. */

const lettersIn = (shown: string) => shown.toUpperCase().replace(/[^A-Z0-9]/g, '');
const wordsIn = (shown: string) => shown.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/** The ids of what the display shows. Without a model, its own words have to do, as in the app. */
export function codesShown(shows: readonly string[], model: Model | null): string[] {
  if (!model) {
    const shown = shows.join(', ');
    if (shown.length > 80) throw new Error('Give only what the display shows, in at most 80 characters.');
    return [shown];
  }
  const { codes } = model.display;
  const idsOf = (shown: string): string[] => {
    const same = codes.find(({ id, name }) => [id, name].some((known) => known.toLowerCase() === shown.trim().toLowerCase()));
    if (same) return [same.id];
    // All of its words, or the check engine light would pass for "Change engine oil".
    const light = codes.find(({ name }) => name.length > 2 && wordsIn(name).every((word) => wordsIn(shown).includes(word)));
    if (light) return [light.id];
    const letters = [...lettersIn(shown)];
    return letters.length > 0 && letters.every((letter) => codes.some(({ id }) => id === letter)) ? letters : [];
  };
  const unknown = shows.filter((shown) => idsOf(shown).length === 0);
  if (unknown.length > 0) {
    const known = codes.map(({ name, means }) => `“${name}” (${lower(means).replace(/\.$/, '')})`);
    throw new Error(`When this car asks for service, it doesn’t show ${unknown.map(quoted).join(' or ')}. It can show ${known.join(', ')}. Ask the owner what it says exactly. A warning light is a problem, and log_problem takes it.`);
  }
  return [...new Set(shows.flatMap(idsOf))];
}
