# src

## Purpose

TypeScript source for the `error-extender` npm library. Owns the public API (`extendError`) and integrates the `helpers/` sub-module.

## Ownership

Library author: Joseph Baking (jpbaking). No external contributors at time of indexing.

## Local Contracts

- `index.ts` holds the whole public API; all exported types and the `extendError` function live here
- `index.mts` is the ESM entry. It only re-exports `index.ts`, so `import` and `require` share one copy; put no logic in it
- Exported surface: `extendError` (default + named), `ExtendOptions`, `ErrorConstructorOptions`, `ExtendedError`, `ExtendedErrorConstructor`, `AggregateErrorConstructorOptions`, `ExtendedAggregateError`, `ExtendedAggregateErrorConstructor`, and the type helpers `ConstructorFor`, `DataOf`, `DataInputOf`, `DeepPartial`, `MergeData`
- Tests are co-located with source as `.test.ts` files; excluded from the TypeScript build (`tsconfig.json`)
- TypeScript strict mode is required; no `any` without an explicit suppression comment
- Build output goes to `dist/` (CommonJS plus the `index.mjs` ESM entry, ES2020 target, no source maps) — never edit `dist/` directly
- `helpers/` exports are internal; do not re-export them from `index.ts`

## Work Guidance

- `extendError(name, options)` returns a real `class ... extends Parent`, so instances are native errors (`util.types.isNativeError`, `Error.isError`, `structuredClone`) — preserve this invariant
- Parent constructors run: a non-`extendError` parent is called as `super(message, { cause })`; a parent carrying the `Symbol.for('error-extender.takesOptions')` marker receives the options object unchanged. The marker is inherited by `class X extends ...` subclasses and shared with other installed copies of the library, so never rename it
- `AggregateError` itself is called as `super(errors, message, { cause })`; custom subclasses of it keep the usual `(message, { cause })`. Only classes that descend from it accept `errors`
- Only the root `extendError` class in a chain resolves options, reading defaults from `new.target` so the most-derived class's defaults win
- `message`, `data`, `cause`, and the extended `stack` (`Error N of M:` entries, then `Caused by:`) are redefined read-only after `super`
- `name` on the prototype stays writable, so `this.name = '...'` in a subclass works as it does on native errors
- Do not call `Error.captureStackTrace`; native subclassing already starts the stack at the caller
- `defaultMessage` inherits from parent if the child does not set one
- `defaultData` inherits from parent if the child does not set one, deep-merges when both are plain objects, and otherwise replaces the parent's
- Instances get a `clone` of `defaultData`; never hand out the class's own object
- `data` is non-enumerable unless `exposeData` is on, because it may hold secrets
- Keep the overloads of `extendError` matching the runtime merge rules; `test/package/types.mts` tests them
- Constructor aliases (`m`, `d`, `c`) must stay in sync with their long forms (`message`, `data`, `cause`)
- `cause` and `errors` accept any value and must never make the constructor throw: they are read while the caller is handling a failure

## Verification

```
npm run lint   # eslint src
npm test       # vitest run --coverage
npm run build && npm run test:package   # public types, ESM/CJS entries, README examples
```

## Feature Map

- **Class factory** — builds the named subclass, resolves its options, and picks the right parent call. Start: `index.ts` (`extendError`, `createRootClass`). Files: `helpers/takes-options.ts`.
- **Defaults** — inherited message and data, deep-merged and copied for each instance. Start: `index.ts`. Files: `helpers/merge.ts`.
- **Cause chains and error lists** — the `Caused by:` and `Error N of M:` text in `stack`, and the `errors` option. Start: `index.ts`. Files: `helpers/describe-errors.ts`.
- **Exposing data** — the opt-in `exposeData` and its `toJSON()`. Start: `index.ts`.
- **Public types** — inferred `data` types and constructor types. Start: `index.ts`.
- **ESM entry** — re-exports the CommonJS build. Start: `index.mts`.

## Child DOX Index

- [src/helpers/DOX.md](helpers/DOX.md) — internal utility functions (`hiddenReadOnly`, `isPlainObject`, `merge`, `clone`, `describeCause`, `listErrors`, `describeErrors`, `takesOptions`)
