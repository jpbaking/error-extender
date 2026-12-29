# test/package

## Purpose

Checks `error-extender` as users install it, which the unit tests in `src/` cannot see.

## Ownership

Library author: Joseph Baking (jpbaking).

## Local Contracts

- `check.mjs` — packs the built package into a temporary project, runs the smoke files, and type-checks `types.mts` plus every README block fenced as `typescript`
- `smoke.cjs`, `smoke.mjs` — load the package through `require` and `import`
- `types.mts` — type-level tests; compiled, never run
- Nothing here ships to npm, and no extra dependencies are allowed

## Work Guidance

- Each README `typescript` block must compile on its own, imports included
- Changing the overloads or exported types in `src/index.ts` needs a matching case in `types.mts`; cover rejected code with `@ts-expect-error`

## Verification

```
npm run build && npm run test:package   # checks dist/, so build first
```

## Feature Map

- **Package check** — packs, installs, loads, and type-checks the package and README examples. Start: `check.mjs`. Files: `smoke.cjs`, `smoke.mjs`, `types.mts`.

## Child DOX Index

- (none)
