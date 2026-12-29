/**
 * Text for a `Caused by:` section. Reads `stack` from any object, so errors
 * from another realm work too, and never throws: it runs while the caller is
 * already handling a failure.
 */
export function describeCause(cause: unknown): string {
  try {
    const stack = (cause as { stack?: unknown }).stack;
    return typeof stack === 'string' ? stack : String(cause);
  } catch {
    return Object.prototype.toString.call(cause);
  }
}
