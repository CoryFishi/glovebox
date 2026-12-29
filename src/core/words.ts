/** Puts texts together. Knows nothing about cars. */

/** Joins 'Tires rotated' to a sentence, but leaves 'A/C', 'HVAC' and 'Jan 2027' alone. */
export const lower = (text: string): string =>
  /^[A-Z][a-z’]/.test(text) && !/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d/.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text;

/** 'a, b and c' */
export const listed = (names: string[]): string => new Intl.ListFormat('en-GB').format(names);

/** Enough of a longer text to stand in a list. */
export function firstLine(text: string | undefined): string {
  const line = text?.trim().split('\n')[0] ?? '';
  return line.length > 90 ? `${line.slice(0, 89).replace(/\W*\s\S*$/, '')}…` : line;
}

/** No longer than a field of the log may be. */
export const cut = (text: string | undefined, most: number): string | undefined => (text && text.length > most ? `${text.slice(0, most - 1).trimEnd()}…` : text || undefined);

export const ended = (text: string): string => (/[.!?…]$/.test(text) ? text : `${text}.`);

/** A number and its unit stay on one line: '50 miles', '(11.7 in)'. */
export const unbroken = (text: string): string =>
  text.replace(/(\d) (?=(?:mi|miles|km|mm|in|ft|qt|quarts|gal|gallons|liters|L|psi|kPa|°F|°C|V|volts|lb|N·m|minutes|hours|days|weeks|months|years)(?![\p{L}\d]))/gu, '$1\u00a0');

/** Only its letters and digits, for names that somebody else writes with a dash, and that a photo has with a gap. */
export const lettersOf = (text: string): string => text.toLowerCase().replace(/[^\p{L}\d]/gu, '');
