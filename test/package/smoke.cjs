const assert = require('node:assert/strict');
const lib = require('error-extender');

assert.equal(lib.default, lib.extendError);

const AppError = lib.extendError('AppError', { defaultData: { status: 500 } });
const ChildError = lib.extendError('ChildError', { parent: AppError });
const err = new ChildError({ message: 'wrapper', cause: new Error('root') });

assert.ok(err instanceof AppError);
assert.deepEqual(err.data, { status: 500 });
assert.match(err.stack, /^ChildError: wrapper\n {4}at .*smoke\.cjs/);
assert.match(err.stack, /\nCaused by: Error: root\n/);
