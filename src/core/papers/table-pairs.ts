/** What can stand before the same word, and that word: 'engine and transmission mounts' are the mounts of both. */
const PAIRS: readonly [before: string, word: string][] = [
  ['engine|motor|trans(?:mission)?|transfer case|diff(?:erential)?|brake|clutch|(?:power )?steering', 'fluids?|oils?'],
  ['engine|motor|trans(?:mission)?|shock|strut', 'mounts?'],
  ['radiator|heater|coolant|vacuum|fuel|brake|ac|a\\/c|(?:power )?steering', 'hoses?|lines?'],
  ['water|fuel|oil|vacuum|(?:power )?steering', 'pumps?'],
  ['crank(?:shaft)?|cam(?:shaft)?|o2|oxygen|abs|maf|map|knock|speed|tps', 'sensors?'],
  ['crank(?:shaft)?|cam(?:shaft)?|axle|pinion|transfer case|door|trunk|hood|window', 'seals?'],
  ['valve cover|oil pan|intake|exhaust|head|timing cover|trans(?:mission)? pan|thermostat', 'gaskets?'],
  ['head|tail|brake|fog|turn|marker|dome|reverse|back-?up|license plate|plate', '(?:lights?|lamps?)(?: bulbs?)?|bulbs?'],
  ['ac|a\\/c|alternator|fan|(?:power )?steering|p\\/s', 'belts?'],
  ['timing|serpentine|drive|accessory|fan|balance(?: shaft)?', 'belts?'],
  ['oil|air|cabin(?: air)?|fuel|gas|trans(?:mission)?', 'filters?'],
  ['door|trunk|hood|window|(?:tail|lift) ?gate', 'locks?|hinges?|latch(?:es)?|handles?|motors?|switch(?:es)?|regulators?'],
];
const RULES = PAIRS.map(([before, word]) => ({ rule: new RegExp(`\\b((?:(?:${before}), ?)*(?:${before}) ?(?:and|&|/) ?)(?=(${before}) (${word})\\b)`, 'gi'), each: new RegExp(`\\b(?:${before})(?= ?(?:,|and\\b|&|/))`, 'gi') }));

/** Says a word that several things share with each of them: 'engine mounts and transmission mounts'. */
export const spelledOut = (words: string): string => RULES.reduce((text, { rule, each }) => text.replace(rule, (list: string, _, last: string, word: string) =>
  // 'Radiator and radiator hoses'
  list.toLowerCase().includes(last.toLowerCase()) ? list : list.replace(each, (one) => `${one} ${/^(?:engine|motor)$/i.test(one) && /^fluids?$/i.test(word) ? 'oil' : word}`)), words);
