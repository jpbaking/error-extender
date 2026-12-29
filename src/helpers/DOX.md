# src/helpers

## Purpose

Internal utility functions for `error-extender`. Not part of the public API; consumed only by `src/index.ts`.

## Ownership

Internal — no direct public consumers.

## Local Contracts

- `hidden-readonly.ts` — exports `hiddenReadOnly(obj, key, value)`: defines a non-enumerable, non-writable, non-configurable property on `obj`
- `merge.ts` — exports `isPlainObject(value)` (guards by `constructor === Object`) and `merge(...objects)` (deep-merge for plain objects, last-write-wins for scalars), and `clone(value)` (deep-copies plain objects and arrays, keeps everything else by reference)
- `takes-options.ts` — exports the `takesOptions` marker symbol
- `describe-errors.ts` — exports `describeCause(cause)` (the text after `Caused by: `, including the causes and `AggregateError` errors that native stacks leave out; must never throw or print a cause twice), `listErrors(errors)` (the `errors` option as an array; must never throw) and `describeErrors(errors)` (their indented stack text, at most 10)
- Tests are co-located as `.test.ts` files; full coverage required. `takes-options.ts` is covered through `src/index.test.ts`

## Work Guidance

- `hiddenReadOnly` must never expose the property to `JSON.stringify` (enumerable: false is the invariant)
- `merge` recurses only when both the accumulator key and incoming key are plain objects; any other type combination overwrites
- `merge` and `clone` must skip `__proto__` keys; assigning one would replace the result's prototype
- Do not export these helpers from `src/index.ts`

## Verification

```
npm test   # vitest run --coverage (coverage must remain at 100% for this folder)
```

## Feature Map

- **Merging and copying** — `isPlainObject`, `merge`, `clone`. Start: `merge.ts`.
- **Stack text** — causes and error lists. Start: `describe-errors.ts`. Files: `takes-options.ts`.
- **Read-only properties** — `hiddenReadOnly`. Start: `hidden-readonly.ts`.

## Child DOX Index

- (none)
