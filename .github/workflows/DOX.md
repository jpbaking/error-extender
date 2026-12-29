# .github/workflows

## Purpose

GitHub Actions workflows for the `error-extender` npm library.

## Ownership

Library author: Joseph Baking (jpbaking).

## Local Contracts

- `ci.yml` — triggers on push to main and on pull requests to main; runs lint → test → build → test:package. No publish step. A newer push cancels the run it makes outdated.
- The job runs on every Node LTS line that still gets updates (22, 24, 26). When a line starts or ends, update the matrix, `engines` in `package.json`, and the README's Install section together
- Publishing to npm is manual: `npm publish` from the repo root (requires npm 2FA OTP). `prepublishOnly` runs lint → test → build → test:package first, so a stale `dist/` can't ship. Creating a GitHub release does NOT publish.

## Work Guidance

- Do not add separate lint/test/build-only workflows unless there is a clear need (e.g., PR checks)
- If publishing is re-automated, gate the publish step behind lint and test in sequence and restore this contract

## Verification

Validate CI by inspecting the Actions tab after a push to main. Confirm a publish with `npm view error-extender version`.

## Feature Map

- **CI** — runs every check on each supported Node LTS line. Start: `ci.yml`.

## Child DOX Index

- (none)
