import { mentionsIn, namesPart } from './job-words.ts';
import type { Visit } from './paper.ts';
import { isOnlyCar } from './visit-car.ts';
import { piecesOf, type Item } from './visit-items.ts';
import { says, shapeOf, type Line } from './visit-lines.ts';
import { moodsOf } from './visit-moods.ts';
import { isSurelyAddress } from './visit-shop.ts';
import { mentionsDeed } from './visit-told.ts';
import { hasVin } from './visit-vin.ts';

/**
 * What a paper says about its customer, the car and itself. On a crooked photo a price can slip into such a line,
 * but nothing in it was bought or done, and a name or a plate has no place in a log.
 */

const PHONE = /(?<!\d)[2-9]\d\d[-. )]{1,3}[2-9]\d\d[-. ]{1,3}\d{4}(?!\d)|\+\d[-. \d]{9,}/;
const MAIL = /[\w.+-] ?@ ?[a-z][\w-]*\.[a-z]{2}/i;
const CARD = /[*x•#]{3,} ?-?\d{4}(?!\d)/i;
const PLATE = /\b(?:lic(?:en[sc]e)?|plate|tag)\b\W{0,3}(?:(?:plate|no|nr|number)\b\W{0,3})?(?!(?:plate|lamp|light|bulb|frame|bracket|holder|cover|screw|bolt|assy|kit)s?\b)(?=[A-Z\d -]*\d)[A-Z\d]{1,4}[ -]?[A-Z\d]{2,5}\b/i;

/** Whether nobody but the customer needs to read it. */
export const isPrivate = (text: string): boolean => PHONE.test(text) || MAIL.test(text) || CARD.test(text) || hasVin(text) || (PLATE.test(text) && !namesPart(text));

const opens = (...phrases: string[]): string => `^[^a-z]*${says(...phrases).source}`;
/** Somebody or a place follows. */
const PEOPLE = new RegExp(opens(
  'customer', 'cust', 'client', 'name', 'guest', 'owner', 'registered owner', 'member', 'insured', 'named insured', 'bill to', 'billed to', 'sold to', 'ship to', 'shipped to', 'deliver to', 'attn', 'driver', 'address', 'service address', 'dear',
  'cashier', 'clerk', 'associate', 'greeter', 'served by', 'advisor', 'service advisor', 'adviser', 'service adviser', 'writer', 'service writer', 'written by', 'salesman', 'salesperson', 'sales rep', 'technician', 'inspector', 'adjuster', 'agent',
  'installed by', 'tested by', 'inspected by', 'performed by', 'authorized by', 'signature', 'customer signature', 'authorized signature', 'signed',
));
const FIELD = opens(
  'phone', 'ph', 'tel', 'fax', 'home', 'cell', 'mobile', 'bus', 'cont', 'plate', 'license', 'lic', 'tag', 'vin', 'serial', 'unit', 'stock', 'policy', 'claim', 'account', 'acct', 'card', 'auth', 'approval', 'terminal', 'ref', 'reference', 'transaction', 'trans', 'trn', 'reg', 'register',
  'invoice', 'inv', 'receipt', 'ticket', 'repair order', 'work order', 'service order', 'order', 'ro', 'r o', 'wo', 'w o', 'po', 'p o', 'estimate', 'quote', 'page', 'store', 'shop', 'station', 'bay', 'date', 'date in', 'date out', 'time', 'mileage', 'mileage in', 'mileage out', 'miles', 'miles in', 'miles out', 'odometer', 'odo', 'odo in', 'odo out',
  'speedometer', 'vehicle', 'veh', 'year', 'yr', 'make', 'model', 'mod', 'color', 'tech', 'slsm', 'duplicate', 'mileage in out', 'miles in out', 'odometer in out', 'odo in out',
  'payment', 'payment type', 'payment method', 'paid by', 'paid with', 'status', 'date of service', 'service date', 'in service date', 'inspection date', 'inspection type', 'test type', 'test code', 'labor op',
);
/** 'INVOICE' in a column of its own, and 'Plate CGR2217' */
const [ALONE, NUMBERED] = [new RegExp(`${FIELD}[^a-z]*$`), new RegExp(`${FIELD}[^a-z]{0,4}(?=[a-z-]{0,5}\\d)`)];
const KNOWN = new RegExp(FIELD);
/** 'Promised date: 5/18', 'Sold by: …' */
const LABEL = /^\W*[A-Za-z][^:#\t\d]{0,28}[:#]/;
/** A label with its number. */
const VALUE = /^[^:#]{1,30}[:#]\W*(?:\S*\d\S*)?|^\W*(?:[A-Za-z]+\W+){1,3}?(?=\S*\d)\S+/;
const GREETING = /^\W*(?:hi|hello|hey|dear|good (?:morning|afternoon|evening))\b(?:[^.]{0,30}[,!]|.{0,9}\bthis is\b)/i;
/** 'Robin Vance, Service Manager', 'Installed in lot by Robin', 'STORE TXK 14' */
const STAFF = /^[^\d\t:]{2,40}\b(?:service|shop|store|parts|general|office) (?:manager|mgr|director|advis[eo]r|writer|consultant)\W*$|^[^\d\t:]{4,40} by (?!(?:hand|request|law|mail|phone|appointment)\b)[a-z]+\W*$|^\W*(?:STORE|SHOP) [A-Z]{2,4} \d{1,5}\W*$/i;
/** Small print, and what a shop tells everybody. If something was done in the same breath, it says more than that. */
const LEGAL = /\b(?:hereby|herein|lien|liens|unless|not to exceed|warranties)\b/i;
const TALK = /\b(?:please|thank you|thanks|you (?:can|may|will|have|brought)|we (?:call|guarantee|come|also|will|accept|appreciate)|your [a-z]+ (?:is|are|was|were|took|needs?|has|looks?|will|may)|is (?:a )?free)\b/i;

const isWork = (text: string): boolean => mentionsIn(text).length > 0 || mentionsDeed(text);
const saysMore = (text: string): boolean => namesPart(text) || isWork(text);

/** 'Service advisor: 212 …' and 'Tag# 118' are one, but not 'Invoice 2207 Detailing', 'Battery: Interstate' and 'Driver mirror'. If somebody has paid for a 'Driver seat cover', it is none either. */
function isField(cell: string, isPaid: boolean): boolean {
  const shape = shapeOf(cell);
  if (ALONE.test(shape) || GREETING.test(cell) || (!isPaid && STAFF.test(cell) && !namesPart(cell))) return true;
  const label = LABEL.exec(cell)?.[0];
  const somebody = PEOPLE.exec(shape)?.[0];
  // 'Greeter: ROBIN  Tires: SAM'
  if (somebody && label) return !saysMore(cell.slice(label.length).split(':')[0]!);
  if (somebody && !isPaid) return !saysMore(shape.slice(somebody.length));
  return (NUMBERED.test(shape) || (label !== undefined && (KNOWN.test(shape) || !saysMore(label)))) && !saysMore(cell.replace(VALUE, ''));
}

/** The same words without a name in them. */
function without(text: string, name: string | undefined): string {
  const words = name?.match(/[a-z\d]+/gi);
  return words ? text.replace(new RegExp(`(?<![a-z\\d])${words.join('[^a-z\\d]+')}(?![a-z\\d])`, 'i'), ' ') : text;
}

/** Whether the name of a part or of some work is none. A long sentence can begin with the car: '2008 Pontiac Torrent 3.4L. New alternator …' */
export const isNoName = (name: string, car: Visit['car']): boolean => isPrivate(name) || isField(name, true) || isOnlyCar(name, car);

/** The lines with a price that are about none of the things on the paper. `days` are the lines with a day. */
export function asideIn(items: readonly Item[], days: ReadonlySet<Line>, { car, shop }: Pick<Visit, 'car' | 'shop'>): Set<Item> {
  const isAside = (cell: string, isPaid: boolean): boolean => {
    const own = without(cell, shop?.value);
    const isTold = !isPaid && (LEGAL.test(own) || (TALK.test(own) && !moodsOf(own).has('done')));
    return (own !== cell && !/[a-z]{2}/i.test(own)) || isTold || isField(own, isPaid) || isPrivate(own) || isSurelyAddress(own) || isOnlyCar(own, car);
  };
  return new Set(items.filter((item) => {
    const { text, main, price, isCharged, line } = item;
    if (price === undefined) return false;
    const isPaid = isCharged === true && !line.isPhoto;
    const cells = text.split('\t').filter((cell) => /[a-z]{2}/i.test(cell));
    const rest = cells.filter((cell) => !isAside(cell, isPaid));
    if (isWork(rest.join(' '))) return false;
    if (isAside(text.slice(main.from, main.to), isPaid)) return true;
    return !namesPart(rest.join(' ')) && (rest.length < cells.length || piecesOf(item).some((piece) => car?.from.includes(piece)) || (isCharged !== true && days.has(line)));
  }));
}
