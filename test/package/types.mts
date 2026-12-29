// Type-level tests, compiled but never run. Each @ts-expect-error fails the
// check if the line below it starts to compile.
import extendErrorDefault, {
  extendError,
  type ExtendedErrorConstructor,
  type ExtendOptions,
} from 'error-extender';

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
function expectType<TExpected>() {
  return <TActual,>(_value: TActual, _same: Equal<TActual, TExpected>): void => {};
}

extendErrorDefault('X');

// Defaults fill in what the instance leaves out.
const AppError = extendError('AppError', {
  defaultData: { status: 503, body: { text: 'x', code: 1 }, tags: ['a'] },
});
new AppError({ data: { status: 401 } });
new AppError({ d: { body: { code: 2 } } });
// @ts-expect-error wrong type
new AppError({ data: { status: 'x' } });
// @ts-expect-error unknown field
new AppError({ data: { other: 1 } });

// Without defaults, required fields stay required.
const Typed = extendError<{ status: number; id: string }>('Typed');
new Typed({ data: { status: 1, id: 'a' } });
// @ts-expect-error id is missing
new Typed({ data: { status: 1 } });

// A child without defaults keeps its parent's types.
const Plain = extendError('Plain', { parent: AppError });
expectType<number | undefined>()(new Plain().data?.status, true);
new Plain({ data: { status: 401 } });
const TypedChild = extendError('TypedChild', { parent: Typed });
// @ts-expect-error id is missing
new TypedChild({ data: { status: 1 } });

// A child with defaults merges them over its parent's types.
const Merged = extendError('Merged', {
  parent: AppError,
  defaultData: { source: 'db', body: { text: 1 } },
});
const merged = new Merged({ data: { status: 1, source: 'x' } }).data!;
expectType<number>()(merged.status, true);
expectType<string>()(merged.source, true);
expectType<number>()(merged.body.text, true);
expectType<number>()(merged.body.code, true);
expectType<string[]>()(merged.tags, true);
expectType<number | undefined>()(Merged.defaultData?.status, true);

// The child's defaults make only the fields they cover optional.
const Partly = extendError('Partly', { parent: Typed, defaultData: { status: 500 } });
new Partly({ data: { id: 'a' } });
// @ts-expect-error id is missing
new Partly({ data: { status: 1 } });

// Class-syntax subclasses, native parents and explicit type arguments.
class Retryable extends AppError {
  readonly retryable = true;
}
expectType<number | undefined>()(
  new (extendError('R', { parent: Retryable }))({ data: { status: 1 } }).data?.status,
  true
);
expectType<unknown>()(new (extendError('N', { parent: TypeError }))({ data: 1 }).data, true);
expectType<{ status: number }>()(
  new (extendError('N', { parent: RangeError, defaultData: { status: 1 } }))().data!,
  true
);
const Explicit = extendError<{ other: string }>('Explicit', { parent: AppError });
expectType<string | undefined>()(new Explicit({ data: { other: 'x' } }).data?.other, true);

// AggregateError parents add `errors`; other classes don't accept it.
const Batch = extendError('Batch', { parent: AggregateError });
expectType<any[]>()(new Batch({ message: 'm', errors: new Set([1]), data: 1 }).errors, true);
// @ts-expect-error not a list
new Batch({ errors: 1 });
// @ts-expect-error errors needs an AggregateError parent
new AppError({ errors: [] });
const BatchChild = extendError('BatchChild', { parent: Batch, defaultData: { status: 1 } });
expectType<number>()(new BatchChild({ errors: [], data: {} }).data!.status, true);
expectType<any[]>()(new (extendError('G', { parent: BatchChild }))({ errors: [] }).errors, true);
const asPlain: ExtendedErrorConstructor<unknown> = Batch;
new asPlain({ message: 'm' });
const TypedBatch = extendError<{ id: string }>('TypedBatch', { parent: AggregateError });
expectType<string | undefined>()(new TypedBatch({ errors: [], data: { id: 'a' } }).data?.id, true);
const TypedDefault = extendError<{ id: string; n: number }>('TypedDefault', {
  parent: AggregateError,
  defaultData: { id: 'a', n: 1 },
});
new TypedDefault({ errors: [], data: { n: 2 } });
class ValidationError extends Error {
  errors: string[] = [];
}
// @ts-expect-error a parent's own unrelated `errors` doesn't add the option
new (extendError('V', { parent: ValidationError }))({ errors: [] });

// Annotations and wrappers written against earlier versions.
const annotated: ExtendedErrorConstructor<{ status: number }> = extendError('A', {
  defaultData: { status: 1 },
});
function wrapper<T>(name: string, options: ExtendOptions<T>): ExtendedErrorConstructor<T> {
  return extendError<T>(name, options);
}
wrapper('W', { parent: annotated, defaultData: 1 });

// Any thrown value is a valid cause.
try {
  throw new Error('x');
} catch (e) {
  expectType<unknown>()(new AppError({ cause: e }).cause, true);
}
