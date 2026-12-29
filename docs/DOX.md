# docs

## Purpose
Static GitHub Pages website for `error-extender`, served at `https://error-extender.lazyway.io` (configured via `CNAME` and `.nojekyll`).

## Ownership
Owns the static landing page (`index.html`), stylesheet (`style.css`), custom logo (`logo.svg`), and GitHub Pages markers (`CNAME`, `.nojekyll`). Does not touch the npm package (`dist/` is owned by `src/` and `package.json`).

## Local Contracts
- Zero build step, zero runtime dependencies; plain static HTML/CSS/SVG served directly from `docs/`.
- System-responsive Auto/Light/Dark theming (`prefers-color-scheme: light` + `[data-theme]` override persisted in `localStorage` key `ee-theme`, with zero-FOUC inline script in `<head>`).
- Keep `CNAME` set to `error-extender.lazyway.io` and keep `.nojekyll` present.
- Code examples and API options must stay accurate to `src/` and `README.md`.

## Feature Map

- **Landing page** — comparison, examples, API table, theme toggle, and copy buttons. Start: `index.html`. Files: `style.css`, `logo.svg`.

## Child DOX Index
- (none)
