/** What `Map.groupBy` does. The connector runs on Node.js 20, which doesn't have it. */
export function groupBy<One, Key>(all: Iterable<One>, keyOf: (one: One, at: number) => Key): Map<Key, One[]> {
  const groups = new Map<Key, One[]>();
  let at = 0;
  for (const one of all) {
    const key = keyOf(one, at);
    const group = groups.get(key);
    if (group) group.push(one);
    else groups.set(key, [one]);
    at += 1;
  }
  return groups;
}
