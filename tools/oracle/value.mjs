/**
 * How values travel between TypeScript and Rust, as JSON. What JSON has no word for gets an object with one field:
 * $undef, $date (milliseconds), $bytes (Base64), $map, $set, $num ('NaN', 'Infinity', '-Infinity'), $fn.
 * A field that is undefined is left out.
 */
export function packed(value) {
  if (value === undefined) return { $undef: true };
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : { $num: String(value) };
  if (typeof value === 'function') return { $fn: true };
  if (value instanceof Date) return { $date: Number.isNaN(value.getTime()) ? null : value.getTime() };
  if (value instanceof Uint8Array) return { $bytes: Buffer.from(value.buffer, value.byteOffset, value.byteLength).toString('base64') };
  if (value instanceof Map) return { $map: [...value].map(([key, one]) => [packed(key), packed(one)]) };
  if (value instanceof Set) return { $set: [...value].map(packed) };
  if (value instanceof RegExp) return { $regex: [value.source, value.flags] };
  if (Array.isArray(value)) return value.map(packed);
  if (typeof value[Symbol.iterator] === 'function' || typeof value.then === 'function') return { $fn: true };
  if (![Object.prototype, null].includes(Object.getPrototypeOf(value))) return { $fn: true };
  return Object.fromEntries(Object.entries(value).filter(([, one]) => one !== undefined).map(([name, one]) => [name, packed(one)]));
}
export const isWhole = (text) => !text.includes('"$fn":true');
