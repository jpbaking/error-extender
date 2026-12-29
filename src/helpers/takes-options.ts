/**
 * Marks classes whose constructor takes an options object rather than
 * (message, options), so a child must forward its arguments unchanged. A
 * registered symbol on the class is inherited by `class X extends ...`
 * subclasses and recognized by other installed copies of this library.
 */
export const takesOptions = Symbol.for('error-extender.takesOptions');
