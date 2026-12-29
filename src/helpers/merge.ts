export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && (value as object).constructor === Object;
}

export function merge(
  ...objects: Record<string, unknown>[]
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const obj of objects) {
    for (const key of Object.keys(obj)) {
      // Assigning this key would replace the result's prototype.
      if (key === '__proto__') continue;
      const existing = result[key];
      const incoming = obj[key];
      if (isPlainObject(existing) && isPlainObject(incoming)) {
        result[key] = merge(existing, incoming);
      } else {
        result[key] = incoming;
      }
    }
  }
  return result;
}

/**
 * Deep-copies plain objects and arrays. Anything else (Date, Map, class
 * instances, functions) is kept by reference, as `structuredClone` would
 * throw on some of those and strip the class from others.
 */
export function clone<T>(value: T, seen = new Map<unknown, unknown>()): T {
  if (!Array.isArray(value) && !isPlainObject(value)) return value;
  if (seen.has(value)) return seen.get(value) as T;

  if (Array.isArray(value)) {
    const copy: unknown[] = [];
    seen.set(value, copy);
    for (const item of value) copy.push(clone(item, seen));
    return copy as T;
  }

  const copy: Record<string, unknown> = {};
  seen.set(value, copy);
  for (const key of Object.keys(value)) {
    if (key !== '__proto__') copy[key] = clone(value[key], seen);
  }
  return copy as T;
}
