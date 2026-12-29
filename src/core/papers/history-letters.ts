import type { Line } from './visit-lines.ts';

/** A web page that was printed to a file can look right and still say something else, because its font has one sign for two letters. */

/** 'instal ed': 'll' became an 'l' and a blank. Every report says 'following' and 'usually' somewhere. */
const TORN = /\b(?:fol ow|usual y|typical y|(?:re)?(?:fil|instal) (?:s|ed|er|ing|ation)\b)/i;
const IN_WORDS = /(?<=[a-z]l) (?=(?:ed|e|e?s|y|ing|ers?|eys?|oys?|isions?|ations?|ators?|ow\w*)\b)/gi;
/** 'Nitrogen fil tires' also stands in reports whose letters are fine. */
const AT_END = /\b(?:(?:re)?fil|(?:re)?instal)(?= |$)/gi;
/** Every word of a name begins with a capital letter, so what doesn't is the end of one: 'Val ey Auto Repair' */
const IN_NAMES = /(?<=[a-z]l) (?=[a-z])(?!(?:of|and|the|at|in|on|by|for|to|with|or|de|la|du)\b)/gi;

/** 'Oil and alter changed', 'Brake euid eushed': 'fi' became an 'a', and 'fl' an 'e'. */
const LOST = /\b(?:veriaed|qualiaed|deanes|arst owner)\b/i;
const LOST_FI = /\ba(?=lters?\b|llers?\b|elds?\b|rst\b|xed\b|tt(?:ed|ings?)\b|nal drive\b|nish)|(?<=\bre)a(?=ll(?:ed|s)?\b|nish)|(?<=[a-z])a(?=ed\b|eld\b)|(?<=i)a(?=cat)|(?<=\bcon)a(?=rm|gur)/g;
const LOST_FL = /\be(?=uids?\b|ush|at tires?\b|eet\b|ood|oor|ex|ow\b|ange|asher|ywheel)|(?<=\b(?:in|de|re|air))e(?=at(?:ed?|ion|or)\b|ect|ow)/g;

/** Puts the letters back, in sentences and in names. */
export function lettersOf(lines: readonly Line[]): { said: (text: string) => string; named: (text: string) => string } {
  const has = (sign: RegExp) => lines.some(({ text }) => sign.test(text));
  const [isTorn, isLost] = [has(TORN), has(LOST)];
  const said = (text: string) => {
    const joined = (isTorn ? text.replace(IN_WORDS, 'l') : text).replace(AT_END, '$&l');
    return isLost ? joined.replace(LOST_FI, 'fi').replace(LOST_FL, 'fl') : joined;
  };
  return { said, named: (text) => (isTorn ? said(text).replace(IN_NAMES, 'l') : said(text)) };
}
