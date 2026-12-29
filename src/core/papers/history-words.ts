import { readName } from '../name.ts';
import { isWork, workIn } from './table-work.ts';

/** What the texts of a printed history are, by themselves: a mileage, an amount, the name of a shop. */

export const isMoney = (text: string): boolean => /^\W*\d[\d,. ]*[.,] ?\d\d\W*$/.test(text) || (/\p{Sc}/u.test(text) && /^\W*\d[\d,. ]*\W*$/.test(text));

/** '84,207 mi' in 'Odometer 84,207 mi'. `undefined` if a text says something else. */
export const standIn = (text: string): string | undefined => STAND.exec(text)?.[1];
const STAND = /^\W*(?:odo(?:meter)?|mileage|miles|at)?\W*((?:\d{1,3}(?:[,.]\d{3})|\d{1,6}|\d{1,3}(?:\.\d)?k) ?(?:mi|miles|kms?)|\d{1,3},\d{3}|\d{5,6})\W*$/i;

/** Who did the work, without a name. */
export const isOwner = (text: string): boolean => /^\W*(?:me|self|myself|diy|owner|home|dealer|mechanic|shop)\W*$/i.test(text);

const SHOP = /\b(?:auto(?:motive)?|garage|motors|motor (?:co|company|cars?|works|sports?)|tires?|lube|shop|dealer(?:ship)?|repairs?|brakes?|mechanics?|collision|glass|transmissions?|honda|toyota|ford|chevrolet|chevy|gmc|buick|nissan|subaru|hyundai|kia|mazda|jeep|dodge|ram|bmw|volkswagen|vw|lexus|acura|service (?:center|station)|car care|firestone|goodyear|midas|pep boys|meineke|valvoline|walmart|costco|les schwab|jiffy)\b/i;
const WORK = /\b(?:chang|replac|rotat|repair(?:ed|ing)|install|inspect|flush|check|balanc|align|servic(?:ed|ing)|fix|pads?|rotors?|filters?|fluid|new|mount|test|tire rotation|brake service|oil)\w*\b|\b(?:recall|campaign|lamps?|lights?|switch|sensors?|modules?|hoses?|calipers?|shoes?|drums?)\b/i;
/** 'Toyota Prius', but not 'Toyota of Springfield' */
const isCar = (text: string): boolean => {
  const { year, make, model } = readName(text);
  return year !== null || (make !== null && !/^(?:of|auto\w*|motors?|service|dealer\w*|center|sales|parts|store|shop|garage)\b/i.test(model));
};
/** 'Springfield Auto', but not 'Tires rotated' */
export const isShopName = (text: string): boolean =>
  text.length < 50 && SHOP.test(text) && !isCar(text) && !/[;:]/.test(text) && text.split(' ').length > 1 && !WORK.test(text) && text.split(' ').every((word) => /^[A-Z\d&#'(]|^(?:and|of|the|at|on|in)$/.test(word));

/** Whose word it is if no shop has told of a visit. */
export const isReporter = (text: string): boolean => /^\W*(?:self|owner|customer|user|driver|member)[- ]?(?:reported|entered|recorded|logged|added)\W*$/i.test(text);

/** 'Springfield Auto' in 'Springfield Auto, Springfield, IL' */
export const withoutTown = (shop: string): string => shop.replace(/(?<=\w), [A-Z][A-Za-z .'’-]*[A-Za-z],? [A-Z]{2}(?: \d{5}(?:-\d{4})?)?$/, '');

/** What can be the name of a shop if others have theirs at the same place: 'Speedy Drop', 'Costco' */
export const isName = (text: string): boolean =>
  text.length < 50 && !isReporter(text) && /^[A-Z][\w'’&.-]*(?: (?:[A-Z\d&#][\w'’&.-]*|and|of|the|at|on|in))*$/.test(text) && !isCar(text) && !isWork(text) && workIn(text).jobs.length === 0;

const PHONE = /\(?\d{3}\)?[ .-]{0,2}\d{3} ?[-.] ?\d{4}/;
const TOWN = /^[A-Za-z][A-Za-z .'’-]+[,.] ?[A-Z]{2}(?: \d{5}(?:-\d{4})?)?$|\b[A-Z]{2},? ?\d{5}(?:-\d{4})?$/;
const SITE = /^(?:https?:\/\/|www\.)?[\w-]+(?:\.[\w-]+)*\.[a-z]{2,8}(?:\/\S*)?$/;
const STREET = /^\d+ .*\b(?:st|street|ave|avenue|rd|road|blvd|hwy|highway|dr|drive|ln|lane|way|pkwy|parkway|ct|court|plaza|suite|ste)\b/i;
export const isAddress = (text: string): boolean => [PHONE, TOWN, SITE, STREET].some((is) => is.test(text));
/** 'Springfield' without its state, if a phone number stands below it. */
export const isTown = (text: string, below: string): boolean => PHONE.test(below) && /^[A-Z][a-z]+(?: [A-Z][a-z]+){0,2}$/.test(text) && !SHOP.test(text);

const STATES = `alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|district of columbia|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi
  |missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|puerto rico|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington
  |west virginia|wisconsin|wyoming|alberta|british columbia|manitoba|new brunswick|newfoundland|nova scotia|ontario|prince edward island|quebec|saskatchewan`.split(/\s*\|/);
export const isState = (text: string): boolean => STATES.includes(text.toLowerCase());

/** What stands below the name of a shop: '4.0 / 5.0', '50 Verified Reviews', '200 Customer' above 'Favorites' */
export const BELOW_NAME = /^\W*(?:\d(?:[.,]\d)? ?\/ ?5(?:[.,]0)?|(?:\d[\d,.]* ?)?(?:verified|customers?|reviews?|favorites?)\b.*|title\b.*|\d[\d,.]*)?\W*$/i;
