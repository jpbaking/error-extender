# error-extender

Simplifies creation of custom `Error` classes for Node.js, with cause-chaining stack traces (à la Java) and deep-merging defaults.

## Why error-extender?

Modern JavaScript has `Error.cause` and class-based custom errors — but there are real gaps that `error-extender` fills.

### Cause chains appear wherever `error.stack` is logged

Many tools log only `error.stack` (Winston's `errors({ stack: true })` format, for example), and native `Error.cause` never shows up there. `error-extender` appends each `Caused by:` section to the stack string itself, so the full chain appears wherever stack traces are written — no extra setup.

Some tools already follow native causes, including Pino's default error serializer and Node's own `console.error(err)`. They work with `error-extender` too, but print the inner causes more than once. If those are your only log outputs, you don't need this feature.

```javascript
// Native — cause is invisible in error.stack
const root = new Error('connection refused');
const err = new Error('query failed', { cause: root });
console.error(err.stack);
// Error: query failed
//     at Object.<anonymous> (/app/index.js:2:13)
//     ...
// (cause never appears)

// error-extender — full chain baked into the stack string
const { extendError } = require('error-extender');
const DatabaseError = extendError('DatabaseError');

const root = new Error('connection refused');
const err = new DatabaseError({ message: 'query failed', cause: root });
console.error(err.stack);
// DatabaseError: query failed
//     at Object.<anonymous> (/app/index.js:8:13)
//     ...
// Caused by: Error: connection refused
//     at Object.<anonymous> (/app/index.js:7:14)
//     ...
```

### Typed, structured context on every error

Native `Error` has no `data` field. Without `error-extender`, attaching structured context (an HTTP status, a request ID, an affected resource) requires manual boilerplate on every custom class.

```typescript
// Native — boilerplate repeated on every custom error class
class HttpError extends Error {
  readonly status: number;
  readonly body?: string;
  constructor(message: string, status: number, body?: string) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.body = body;
  }
}
```

```typescript
// error-extender — typed data in one call, no boilerplate
import { extendError } from 'error-extender';

interface HttpErrorData { status: number; body?: string }

const HttpError = extendError<HttpErrorData>('HttpError');

const err = new HttpError({ data: { status: 404, body: 'Not Found' } });
err.data?.status; // number — fully typed
```

### Default values cascade and deep-merge down the hierarchy

Define `defaultMessage` and `defaultData` once at the parent level; child errors inherit them automatically. When both parent and child `defaultData` are plain objects, they deep-merge (child wins on conflict) — so a `DatabaseError` can inherit `{ status: 500 }` from `ServiceError` and only override what it needs.

```typescript
import { extendError } from 'error-extender';

const ServiceError = extendError('ServiceError', {
  defaultMessage: 'A service error has occurred.',
  defaultData: { status: 500 },
});

const DatabaseError = extendError('DatabaseError', {
  parent: ServiceError,
  // no defaultMessage — inherits from ServiceError
  defaultData: { message: 'A database error has occurred.' },
});

console.log(DatabaseError.defaultData);
// { status: 500, message: 'A database error has occurred.' }
//   ^^ status inherited from ServiceError, message added by DatabaseError

const err = new DatabaseError(); // no args needed
console.log(err.message); // 'A service error has occurred.'  (inherited)
console.log(err.data);    // { status: 500, message: 'A database error has occurred.' }
```

### Stack traces point at your code, not library internals

Errors are built as real subclasses of their parent, so the engine drops library frames for you and every trace starts at the call site in your application.

```
// Without captureStackTrace — library internals pollute the top of the stack
Error: something went wrong
    at new ExtendedErrorImpl (node_modules/error-extender/dist/index.js:18:5)
    at Object.<anonymous> (/app/service.js:12:9)   <-- your code, buried
    ...

// error-extender — trace starts directly at your call site
ServiceError: something went wrong
    at Object.<anonymous> (/app/service.js:12:9)   <-- your code, first
    ...
```

### Real native errors

Instances are genuine `Error` objects, not look-alikes. `Error.isError(err)`, `util.types.isNativeError(err)`, and `Object.prototype.toString` all recognize them, and `structuredClone` (used when posting to worker threads) keeps the message, `cause`, and the `Caused by:` stack.

## Install

```sh
npm install error-extender
```

Requires Node.js 22 or later. Tested on every supported LTS line (currently 22, 24, and 26). Works with both `import` and `require`.

## Quick Start

**TypeScript**

```typescript
import { extendError } from 'error-extender';

const CustomError = extendError('CustomError');

const rootCause = new Error('something broke deep down');

throw new CustomError({ message: 'An error has occurred.', cause: rootCause });
```

**Plain JS (CommonJS)**

```javascript
const { extendError } = require('error-extender');

const CustomError = extendError('CustomError');

const rootCause = new Error('something broke deep down');

throw new CustomError({ message: 'An error has occurred.', cause: rootCause });
```

The thrown error's `.stack` will include the full cause chain:

```
CustomError: An error has occurred.
    at Object.<anonymous> (/opt/app/index.js:7:7)
    ...
Caused by: Error: something broke deep down
    at Object.<anonymous> (/opt/app/index.js:5:19)
    ...
```

## Features

### Creating Custom Error Classes

```typescript
// TypeScript
import { extendError } from 'error-extender';

const AppError = extendError('AppError');
```

```javascript
// Plain JS
const { extendError } = require('error-extender');

const AppError = extendError('AppError');
```

The second argument accepts options:

| key              | type                                     | description                              |
| ---------------- | ---------------------------------------- | ---------------------------------------- |
| `parent`         | `Error` constructor _(or subclass of it)_ | Parent error class to extend (default: `Error`). Its constructor is called as `super(message, { cause })` unless it was made by `extendError` or is [`AggregateError`](#grouping-several-errors) |
| `defaultMessage` | `string`                                 | Fallback message when none is provided   |
| `defaultData`    | `any`                                    | Fallback data (deep-merged with instance `data` if both are plain objects). Each instance gets its own copy of the plain objects and arrays in it |
| `exposeData`     | `boolean`                                | Include `data` in logs and JSON (default: `false`, or the parent's setting). See [Logging `data`](#logging-data) |

### Error Hierarchies

Custom errors can extend other custom errors. `instanceof` checks work across the full hierarchy.

```typescript
// TypeScript
import { extendError } from 'error-extender';

const AppError    = extendError('AppError');
const ServiceError = extendError('ServiceError', { parent: AppError });
const DatabaseError = extendError('DatabaseError', { parent: ServiceError });

const err = new DatabaseError();
console.log(err instanceof DatabaseError); // true
console.log(err instanceof ServiceError);  // true
console.log(err instanceof AppError);      // true
console.log(err instanceof Error);         // true
```

```javascript
// Plain JS
const { extendError } = require('error-extender');

const AppError     = extendError('AppError');
const ServiceError = extendError('ServiceError', { parent: AppError });
const DatabaseError = extendError('DatabaseError', { parent: ServiceError });

const err = new DatabaseError();
console.log(err instanceof DatabaseError); // true
console.log(err instanceof ServiceError);  // true
console.log(err instanceof AppError);      // true
console.log(err instanceof Error);         // true
```

### Default Message & Data Inheritance

`defaultMessage` and `defaultData` cascade down the hierarchy. Children inherit parent defaults and can override or extend them; a child that sets no `defaultData` gets its parent's.

```typescript
// TypeScript
import { extendError } from 'error-extender';

const AppError = extendError('AppError', {
  defaultMessage: 'An unhandled error has occurred.',
  defaultData: { status: 503, message: 'Service unavailable.' },
});

const ServiceError = extendError('ServiceError', {
  parent: AppError,
  defaultMessage: 'A service error has occurred.',
  defaultData: { status: 500, message: 'Internal server error.' },
});

const DatabaseError = extendError('DatabaseError', {
  parent: ServiceError,
  // no defaultMessage — inherits ServiceError's
  defaultData: { message: 'A database error has occurred.' },
});

console.log(DatabaseError.defaultData);
// { status: 500, message: 'A database error has occurred.' }
//   ^^ status inherited from ServiceError, message overridden
```

```javascript
// Plain JS
const { extendError } = require('error-extender');

const AppError = extendError('AppError', {
  defaultMessage: 'An unhandled error has occurred.',
  defaultData: { status: 503, message: 'Service unavailable.' },
});

const ServiceError = extendError('ServiceError', {
  parent: AppError,
  defaultMessage: 'A service error has occurred.',
  defaultData: { status: 500, message: 'Internal server error.' },
});

const DatabaseError = extendError('DatabaseError', {
  parent: ServiceError,
  defaultData: { message: 'A database error has occurred.' },
});

console.log(DatabaseError.defaultData);
// { status: 500, message: 'A database error has occurred.' }
```

### Constructor Options

Custom errors accept a single options object:

| key       | alias | type                | description                      |
| :-------- | :---: | ------------------- | -------------------------------- |
| `message` | `m`   | `string`            | Error message                    |
| `data`    | `d`   | `any`               | Arbitrary attached data          |
| `cause`   | `c`   | `any`               | The underlying cause: usually an `Error`, but any thrown value works |

Classes that descend from `AggregateError` also accept [`errors`](#grouping-several-errors).

Aliases (`m`, `d`, `c`) are evaluated first; if `m` is truthy it takes precedence over `message`.

```typescript
// TypeScript
import { extendError } from 'error-extender';

const ServiceError = extendError('ServiceError');

try {
  // ...something that throws
} catch (err) {
  throw new ServiceError({
    message: 'Failed to call downstream service.',
    data: { ref: '7e9f876ca116' },
    cause: err,
  });
}
```

```javascript
// Plain JS
const { extendError } = require('error-extender');

const ServiceError = extendError('ServiceError');

try {
  // ...something that throws
} catch (err) {
  throw new ServiceError({
    message: 'Failed to call downstream service.',
    data: { ref: '7e9f876ca116' },
    cause: err,
  });
}
```

### Instance Properties

In addition to the standard `name`, `message`, and `stack`:

| property | description                              |
| -------- | ---------------------------------------- |
| `data`   | The resolved data (instance `data` deep-merged with `defaultData` when both are plain objects) |
| `cause`  | The cause, exactly as passed in          |

### Instance `data` Merges with `defaultData`

When both `defaultData` and the instance `data` are plain objects, they are deep-merged (instance values win on conflict).

```typescript
// TypeScript
import { extendError } from 'error-extender';

const AppError = extendError('AppError', {
  defaultData: { status: 503, message: 'Service unavailable.' },
});

const err = new AppError({ data: { status: 401 } });

console.log(err.data);
// { status: 401, message: 'Service unavailable.' }
//   ^^ status overridden, message filled from defaultData
```

```javascript
// Plain JS
const { extendError } = require('error-extender');

const AppError = extendError('AppError', {
  defaultData: { status: 503, message: 'Service unavailable.' },
});

const err = new AppError({ data: { status: 401 } });

console.log(err.data);
// { status: 401, message: 'Service unavailable.' }
```

### Cause Chain in Stack Traces

Each `Caused by:` section appends the full stack of the causing error, arbitrarily deep. That includes causes set on native errors, such as the connection error behind a failed `fetch()`. A cause without a stack, such as a thrown string, is converted with `String(cause)`; a `null` cause adds no section. If the cause is an `AggregateError`, such as one from `Promise.any()`, its individual errors are printed too, although its own stack leaves them out.

```typescript
// TypeScript
import { extendError } from 'error-extender';

const ServiceError  = extendError('ServiceError');
const DatabaseError = extendError('DatabaseError', { parent: ServiceError });

try {
  try {
    throw new Error('connection refused');
  } catch (root) {
    throw new DatabaseError({ message: 'Query failed.', cause: root });
  }
} catch (dbErr) {
  throw new ServiceError({ message: 'Could not load user.', cause: dbErr });
}
```

```javascript
// Plain JS
const { extendError } = require('error-extender');

const ServiceError  = extendError('ServiceError');
const DatabaseError = extendError('DatabaseError', { parent: ServiceError });

try {
  try {
    throw new Error('connection refused');
  } catch (root) {
    throw new DatabaseError({ message: 'Query failed.', cause: root });
  }
} catch (dbErr) {
  throw new ServiceError({ message: 'Could not load user.', cause: dbErr });
}
```

Stack trace output:

```
ServiceError: Could not load user.
    at Object.<anonymous> (/opt/app/index.js:14:9)
    ...
Caused by: DatabaseError: Query failed.
    at Object.<anonymous> (/opt/app/index.js:10:11)
    ...
Caused by: Error: connection refused
    at Object.<anonymous> (/opt/app/index.js:7:11)
    ...
```

### Grouping Several Errors

With `AggregateError` as the `parent`, a class also accepts `errors`: any iterable of the individual failures. Each one is printed in the stack trace, before the cause.

```typescript
import { extendError } from 'error-extender';

const BatchError = extendError('BatchError', { parent: AggregateError });

async function importAll(jobs: Promise<void>[]) {
  const results = await Promise.allSettled(jobs);
  const errors = results.flatMap((r) => (r.status === 'rejected' ? [r.reason] : []));

  if (errors.length > 0) {
    throw new BatchError({ message: 'Import failed.', errors });
  }
}
```

```
BatchError: Import failed.
    at ...
  Error 1 of 2: Error: disk full
      at ...
  Error 2 of 2: Error: timed out
      at ...
```

`err.errors` always holds the full list, but the stack shows only the first 10. Child classes accept `errors` too. A `class` of your own that extends `AggregateError` is still called as `super(message, { cause })` when used as a `parent`, so give it a constructor that accepts that.

### Logging `data`

By default `data` is non-enumerable, so it stays out of `console.error`, `JSON.stringify`, and loggers. Set `exposeData: true` to include it; child classes inherit the setting and can turn it off again with `exposeData: false`.

```typescript
import { extendError } from 'error-extender';

const AppError = extendError('AppError', { exposeData: true });

const err = new AppError({ message: 'Lookup failed.', data: { requestId: '7e9f' } });

console.log(JSON.stringify(err));
// {"name":"AppError","message":"Lookup failed.","data":{"requestId":"7e9f"}}
```

This makes `data` enumerable, which is what Winston, Pino, and `console.error` look for, and adds a `toJSON()` method for `JSON.stringify`. `toJSON()` leaves out the stack and cause. Only turn it on for errors whose `data` never holds secrets, because it will end up anywhere the error is logged or sent.

### TypeScript: Typed `data`

Types are inferred from `defaultData` and `parent`. Fields that have a default are optional when you create an error:

```typescript
import { extendError } from 'error-extender';

const AppError = extendError('AppError', { defaultData: { status: 500 } });

const DatabaseError = extendError('DatabaseError', {
  parent: AppError,
  defaultData: { table: 'unknown' },
});

const err = new DatabaseError({ data: { table: 'users' } });

err.data?.status; // number — inherited from AppError
err.data?.table;  // string
```

Pass a type parameter to set the type yourself. It replaces the type inferred from `parent`, so include any inherited fields you need.

```typescript
import { extendError } from 'error-extender';

interface HttpErrorData {
  status: number;
  body?: string;
}

const HttpError = extendError<HttpErrorData>('HttpError', {
  defaultData: { status: 500 },
});

const err = new HttpError({ data: { status: 404, body: 'Not Found' } });

console.log(err.data?.status); // 404  (typed as HttpErrorData)
```

### Extending with Class Syntax

Generated classes are real classes, so you can extend them to add fields or methods. Constructors still take the options object.

```typescript
import { extendError } from 'error-extender';

const ServiceError = extendError('ServiceError', { defaultMessage: 'A service error has occurred.' });

class RetryableError extends ServiceError {
  readonly retryable = true;
}

const err = new RetryableError({ cause: new Error('timeout') });
err.retryable; // true
err.message;   // 'A service error has occurred.'
```

The subclass keeps its parent's `name`. To give it its own, extend a class that already has the right one:

```typescript
import { extendError } from 'error-extender';

const ServiceError = extendError('ServiceError');

class RetryableError extends extendError('RetryableError', { parent: ServiceError }) {
  readonly retryable = true;
}
```

Setting `this.name` in the constructor works too, but the stack trace may still start with the parent's name, because the stack is built before your constructor code runs. To change `defaultMessage` or `defaultData`, use `extendError`; those are read-only.

## Upgrading from 3.x

- **`cause` accepts any value.** A non-`Error` cause no longer throws a `TypeError`. In TypeScript, `err.cause` is now `unknown`, as in native `Error`, so narrow it (`err.cause instanceof Error`) before use.
- **Children inherit `defaultData`.** A child that sets none used to get `undefined`.
- **Child classes inherit their parent's `data` type.** A child whose `data` has a different shape needs a type parameter: `extendError<MyData>('Child', { parent })`.
- **The default import is the function in native ES modules.** `import extendError from 'error-extender'` used to give an object there. If you worked around that with `.default` or `.extendError`, remove the workaround.
- **Only the package root can be imported.** Deep paths such as `error-extender/dist/index.js` no longer resolve.
- **Mixing installed copies works** when both are 4.0.0 or later.

## Upgrading from 2.x

3.x keeps the 2.x API. Under the hood, it builds a real `class ... extends Parent` instead of linking prototypes, so:

- **Parent constructors now run.** A custom `parent` that was not made by `extendError` is called as `super(message, { cause })`. If its constructor expects other arguments, wrap it or adapt its signature.
- **Instances are native errors.** `Error.isError`, `util.types.isNativeError`, `Object.prototype.toString` (`[object Error]`), and `structuredClone` now treat them as errors. Code that relied on the old results will see different values.
- **Mixing with 2.x classes is not supported.** Do not pass a class made by error-extender 2.x as `parent`.

## 100% Code Coverage

Test coverage is verified on every build via `npm test`.

## License

### Zero-Clause BSD License (0BSD)

#### Copyright (c) 2018 Joseph Baking

Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted.

**THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.**
