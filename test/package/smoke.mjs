import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import extendErrorDefault, { extendError } from 'error-extender';

assert.equal(typeof extendErrorDefault, 'function');
assert.equal(extendErrorDefault, extendError);
// import and require must share one copy of the library.
assert.equal(createRequire(import.meta.url)('error-extender').extendError, extendError);
assert.equal(new (extendError('AppError'))({ message: 'm' }).message, 'm');
