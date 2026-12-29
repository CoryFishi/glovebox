import { core } from './core.ts';
import type { Care, CareItem } from './care.ts';
import type { Units } from './format.ts';
import type { CarNow } from './now.ts';
import type { Entry, NoticedEntry } from './records.ts';
import type { Cause, Symptom } from './symptoms.ts';

/** What the log and the plan say, in whole lines for Claude. The report and the connector take them from here, so both say the same. */
type Part = string | false | null | undefined;
/** Parts that may end in a mark of their own, as full sentences. */
export const sentences: (parts: Part[]) => string = core.of('for-claude', 'sentences');
/** Somebody's own words, on one line. */
export const inOneLine: (text: string) => string = core.of('for-claude', 'inOneLine');
export const quoted: (text: string) => string = core.of('for-claude', 'quoted');
/** 'Aug 28, 2026, 113,790 mi: Engine air filter replaced. Done by the owner. $17.90. Parts: ACDelco A1627C. “Had to pull the intake hose off to get at it.”' */
export const entryLine: (entry: Entry, now: CarNow, units: Units) => string = core.of('for-claude', 'entryLine');
/** 'about 116,800 mi today, worked out from the last reading (116,749 mi on Dec 25, 2026) and about 25 mi a day' */
export const mileageText: ({ mileage: { now, last, pace, assumed }, today }: Care, units: Units) => string = core.of('for-claude', 'mileageText');
/** The whole plan by state, or `null` if there is none. `full` adds notes and facts to what isn't due yet as well. */
export const carePlanText: ({ care }: CarNow, units: Units, full?: boolean) => string | null = core.of('for-claude', 'carePlanText');
/** 'Change the oil and filter: the car has asked since Dec 18, 2026. Last done Jun 22, 2026 at 109,281 mi. Every year (owner’s manual, page 6-5).' `full` adds what to know and what to buy. */
export const careLine: (item: CareItem, care: Care, units: Units, full?: boolean) => string = core.of('for-claude', 'careLine');
/** 'How to check' and 'What usually fixes it' for each, after what to know before anybody touches this car. */
export const causesText: (causes: readonly Cause[], { looks }: Pick<CarNow, 'looks'>) => string = core.of('for-claude', 'causesText');
export const causesLeft: (symptom: Symptom, { ruledOut }: Pick<NoticedEntry, 'ruledOut'>, { looks }: CarNow) => Cause[] = core.of('for-claude', 'causesLeft');
