/**
 * Takes an id as it is in the URL.
 * Returns `undefined` if the value isn't a positive whole number in its usual form.
 */
export function parseId(value: unknown): number | undefined {
  // `Number` also accepts other forms, such as "0x1" and "1.0".
  if (typeof value !== "string" || !/^[1-9][0-9]*$/.test(value)) return undefined;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : undefined;
}
