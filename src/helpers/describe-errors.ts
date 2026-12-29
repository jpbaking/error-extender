import { takesOptions } from './takes-options';

/** Longer lists are cut off in the stack, so one big batch can't flood a log. */
const MAX_PRINTED = 10;

/**
 * Turns the `errors` option into a new array. Never throws: a value that isn't
 * a list, or fails while being read, becomes the only item. That includes
 * strings, which would otherwise be split into characters.
 */
export function listErrors(errors: unknown): unknown[] {
  if (errors === undefined || errors === null) return [];
  if (typeof errors !== 'object') return [errors];
  try {
    return [...(errors as Iterable<unknown>)];
  } catch {
    return [errors];
  }
}

/**
 * True for an AggregateError whose stack leaves out its errors, as native ones
 * do. Classes made by this library print theirs already. The name check covers
 * errors from another realm.
 */
function hidesErrors(cause: unknown): cause is AggregateError {
  const { name, constructor, errors } = cause as AggregateError;
  return (
    (cause instanceof AggregateError || name === 'AggregateError') &&
    Array.isArray(errors) &&
    !(takesOptions in constructor)
  );
}

/**
 * The cause of an error whose stack leaves it out, as native ones do. A stack
 * that already has a `Caused by:` section, like those made by this library, is
 * complete. Some older libraries have a `cause()` method, which is skipped.
 */
function hiddenCause(error: unknown, stack: string): unknown {
  const { cause } = error as { cause?: unknown };
  return typeof cause === 'function' || stack.includes('\nCaused by: ') ? undefined : cause;
}

/**
 * Text for a `Caused by:` section or a listed error, followed by the errors and
 * causes its own stack leaves out. Reads `stack` from any object, so errors
 * from another realm work too, and never throws: it runs while the caller is
 * already handling a failure. `ancestors` stops errors that contain or cause
 * themselves from being followed forever.
 */
export function describeCause(cause: unknown, ancestors: unknown[] = []): string {
  let text: string | undefined;
  try {
    const stack = (cause as { stack?: unknown }).stack;
    if (typeof stack !== 'string') return String(cause);
    text = stack;
    if (ancestors.includes(cause)) return text;

    const path = [...ancestors, cause];
    if (hidesErrors(cause)) text += describeErrors(cause.errors, path);
    const next = hiddenCause(cause, stack);
    if (next !== undefined && next !== null) {
      text += `\nCaused by: ${describeCause(next, path)}`;
    }
    return text;
  } catch {
    return text ?? Object.prototype.toString.call(cause);
  }
}

/**
 * Stack text for a list of errors. It is indented, so a `Caused by:` inside one
 * of them can't be mistaken for the cause of the error that holds the list.
 */
export function describeErrors(errors: unknown[], ancestors: unknown[] = []): string {
  let text = '';
  errors.slice(0, MAX_PRINTED).forEach((error, index) => {
    const described = describeCause(error, ancestors).replace(/\n/g, '\n  ');
    text += `\n  Error ${index + 1} of ${errors.length}: ${described}`;
  });
  if (errors.length > MAX_PRINTED) {
    text += `\n  ... and ${errors.length - MAX_PRINTED} more`;
  }
  return text;
}
