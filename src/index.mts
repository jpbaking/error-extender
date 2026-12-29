// ESM entry. It re-exports the CommonJS build, so `import` and `require` share
// one copy of the library.
export type * from './index.js';
export { extendError, extendError as default } from './index.js';
