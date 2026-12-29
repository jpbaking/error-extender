import { describeCause, describeErrors, listErrors } from './helpers/describe-errors';
import { hiddenReadOnly } from './helpers/hidden-readonly';
import { clone, isPlainObject, merge } from './helpers/merge';
import { takesOptions } from './helpers/takes-options';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyErrorConstructor = new (...args: any[]) => Error;

export interface ExtendOptions<TData = unknown> {
  parent?: AnyErrorConstructor;
  defaultMessage?: string;
  defaultData?: TData;
  /**
   * Makes `data` enumerable, so loggers and `console.error` print it, and adds
   * a `toJSON()` returning `name`, `message` and `data`. Inherited by child
   * classes. Off by default, because `data` may hold secrets.
   */
  exposeData?: boolean;
}

export interface ErrorConstructorOptions<TData = unknown> {
  message?: string;
  /** Alias for `message` */
  m?: string;
  data?: TData;
  /** Alias for `data` */
  d?: TData;
  /** Any thrown value, as with native `Error` */
  cause?: unknown;
  /** Alias for `cause` */
  c?: unknown;
}

export interface ExtendedError<TData = unknown> extends Error {
  readonly data?: TData;
  readonly cause?: unknown;
}

/**
 * `TInput` is the `data` the constructor accepts. It differs from `TData` when
 * the class has defaults, which fill in whatever the caller leaves out.
 */
export interface ExtendedErrorConstructor<TData = unknown, TInput = TData> {
  new (options?: ErrorConstructorOptions<TInput>): ExtendedError<TData>;
  readonly defaultMessage?: string;
  readonly defaultData?: TData;
  readonly exposeData?: boolean;
}

export interface AggregateErrorConstructorOptions<TData = unknown>
  extends ErrorConstructorOptions<TData> {
  /** The individual errors, as in native `AggregateError` */
  errors?: Iterable<unknown>;
}

export interface ExtendedAggregateError<TData = unknown> extends ExtendedError<TData> {
  // `any`, as in TypeScript's own AggregateError
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  errors: any[];
}

/**
 * A class made by `extendError` whose parent is, or descends from,
 * `AggregateError`. It doesn't extend ExtendedErrorConstructor, because that
 * would add a second `new` signature, and `InstanceType` reads the last one.
 */
export interface ExtendedAggregateErrorConstructor<TData = unknown, TInput = TData> {
  new (options?: AggregateErrorConstructorOptions<TInput>): ExtendedAggregateError<TData>;
  readonly defaultMessage?: string;
  readonly defaultData?: TData;
  readonly exposeData?: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyAggregateErrorConstructor = new (...args: any[]) => Error & { errors: any[] };

/**
 * Picks the aggregate type when `TParent` descends from `AggregateError`. Its
 * `errors` is `any[]`, which tells it apart from an unrelated class that has,
 * say, `errors: string[]`.
 */
export type ConstructorFor<TParent extends AnyErrorConstructor, TData, TInput> =
  InstanceType<TParent> extends { errors: (infer TItem)[] }
    ? 0 extends 1 & TItem
      ? ExtendedAggregateErrorConstructor<TData, TInput>
      : ExtendedErrorConstructor<TData, TInput>
    : ExtendedErrorConstructor<TData, TInput>;

/** Object types that are replaced as a whole, never merged key by key. */
type Unmergeable =
  | readonly unknown[]
  | ((...args: never[]) => unknown)
  | Date
  | RegExp
  | Error
  | ReadonlyMap<unknown, unknown>
  | ReadonlySet<unknown>;

export type DeepPartial<T> = T extends Unmergeable
  ? T
  : T extends object
    ? { [K in keyof T]?: DeepPartial<T[K]> }
    : T;

/** The type of deep-merging `TChild` over `TParent`. */
export type MergeData<TParent, TChild> = TChild extends Unmergeable
  ? TChild
  : TParent extends Unmergeable
    ? TChild
    : TChild extends object
      ? TParent extends object
        ? {
            [K in keyof (Omit<TParent, keyof TChild> & TChild)]: K extends keyof TChild
              ? K extends keyof TParent
                ? MergeData<NonNullable<TParent[K]>, TChild[K]>
                : TChild[K]
              : (Omit<TParent, keyof TChild> & TChild)[K];
          }
        : TChild
      : TChild;

/** The `data` type of a class made by `extendError`, or `unknown`. */
export type DataOf<TClass extends AnyErrorConstructor> =
  InstanceType<TClass> extends { readonly data?: infer TData }
    ? Exclude<TData, undefined>
    : unknown;

/** The `data` type its constructor accepts, or `unknown`. */
export type DataInputOf<TClass extends AnyErrorConstructor> =
  NonNullable<ConstructorParameters<TClass>[0]> extends ErrorConstructorOptions<infer TInput>
    ? TInput
    : unknown;

interface ErrorDefaults {
  defaultMessage?: string;
  defaultData?: unknown;
  exposeData?: boolean;
}

function createRootClass(Parent: AnyErrorConstructor): AnyErrorConstructor {
  const isAggregate = Parent === AggregateError || Parent.prototype instanceof AggregateError;

  const Root = class extends Parent {
    constructor(opts: AggregateErrorConstructorOptions = {}) {
      // new.target is the most-derived class, so its defaults win.
      const { defaultMessage, defaultData, exposeData } = new.target as ErrorDefaults;

      const cause = opts.c ?? opts.cause;
      const message = opts.m || opts.message || defaultMessage || '';
      const nativeOptions = cause === undefined ? undefined : { cause };
      const errors = isAggregate ? listErrors(opts.errors) : [];
      // Only AggregateError itself takes the errors first. A custom subclass is
      // called like any other custom parent.
      super(
        ...(Parent === AggregateError
          ? [errors, message, nativeOptions]
          : [message, nativeOptions])
      );
      hiddenReadOnly(this, 'message', message);

      // Defaults are copied so that changing one error's data can't leak into
      // the class or its other instances.
      const rawData = opts.d ?? opts.data;
      let data: unknown;
      if (isPlainObject(rawData) && isPlainObject(defaultData)) {
        data = merge(clone(defaultData), rawData);
      } else if (rawData !== undefined) {
        data = rawData;
      } else {
        data = clone(defaultData);
      }
      Object.defineProperty(this, 'data', {
        value: data,
        enumerable: exposeData === true && data !== undefined,
        writable: false,
        configurable: false,
      });

      if (isAggregate && opts.errors !== undefined) {
        // Replaces whatever a custom subclass made of its arguments.
        Object.defineProperty(this, 'errors', {
          value: errors,
          enumerable: false,
          writable: true,
          configurable: true,
        });
      }

      let details = describeErrors(errors);
      if (cause !== undefined) {
        hiddenReadOnly(this, 'cause', cause);
        // `cause: null` is how callback-style code says "no cause".
        if (cause !== null) details += `\nCaused by: ${describeCause(cause)}`;
      }
      if (details) hiddenReadOnly(this, 'stack', `${this.stack}${details}`);
    }
  };
  hiddenReadOnly(Root, takesOptions, true);
  return Root;
}

function toJSON(this: ExtendedError): Pick<ExtendedError, 'name' | 'message' | 'data'> {
  return { name: this.name, message: this.message, data: this.data };
}

// The first two overloads infer types from `parent`. An explicit type argument,
// as in `extendError<MyData>(...)`, skips them, so AggregateError parents need
// their own pair.
export function extendError<TParent extends AnyErrorConstructor, TDefault>(
  name: string,
  options: ExtendOptions<TDefault> & { parent: TParent; defaultData: TDefault }
): ConstructorFor<
  TParent,
  MergeData<DataOf<TParent>, TDefault>,
  MergeData<DataInputOf<TParent>, DeepPartial<TDefault>>
>;
export function extendError<TParent extends AnyErrorConstructor>(
  name: string,
  options: ExtendOptions<undefined> & { parent: TParent }
): ConstructorFor<TParent, DataOf<TParent>, DataInputOf<TParent>>;
export function extendError<TData>(
  name: string,
  options: ExtendOptions<TData> & { parent: AnyAggregateErrorConstructor; defaultData: TData }
): ExtendedAggregateErrorConstructor<TData, DeepPartial<TData>>;
export function extendError<TData>(
  name: string,
  options: ExtendOptions<TData> & { parent: AnyAggregateErrorConstructor }
): ExtendedAggregateErrorConstructor<TData>;
export function extendError<TData>(
  name: string,
  options: ExtendOptions<TData> & { defaultData: TData }
): ExtendedErrorConstructor<TData, DeepPartial<TData>>;
export function extendError<TData = unknown>(
  name: string,
  options?: ExtendOptions<TData>
): ExtendedErrorConstructor<TData>;
export function extendError(
  name: string,
  options: ExtendOptions = {}
): ExtendedErrorConstructor {
  if (typeof name !== 'string' || !name.trim()) {
    throw new TypeError('`name` must be a non-blank string');
  }

  const Parent: AnyErrorConstructor = options.parent ?? Error;
  if (Parent !== Error && !(Parent.prototype instanceof Error)) {
    throw new TypeError('`options.parent` must be an Error constructor');
  }

  const inherited = Parent as ErrorDefaults;

  const defaultMessage =
    typeof options.defaultMessage === 'string' && options.defaultMessage.trim()
      ? options.defaultMessage
      : inherited.defaultMessage;

  let defaultData = options.defaultData;
  if (defaultData === undefined) {
    defaultData = inherited.defaultData;
  } else if (isPlainObject(defaultData) && isPlainObject(inherited.defaultData)) {
    defaultData = merge(inherited.defaultData, defaultData);
  }

  const exposeData = options.exposeData ?? inherited.exposeData;

  const ExtendedErrorImpl =
    takesOptions in Parent ? class extends Parent {} : createRootClass(Parent);

  Object.defineProperty(ExtendedErrorImpl, 'name', { value: name, configurable: true });
  // Writable, as on native errors: a read-only `name` here would make the common
  // `this.name = '...'` in a subclass constructor throw.
  Object.defineProperty(ExtendedErrorImpl.prototype, 'name', {
    value: name,
    enumerable: false,
    writable: true,
    configurable: true,
  });
  hiddenReadOnly(ExtendedErrorImpl, 'defaultMessage', defaultMessage);
  hiddenReadOnly(ExtendedErrorImpl, 'defaultData', defaultData);
  hiddenReadOnly(ExtendedErrorImpl, 'exposeData', exposeData);
  if (options.exposeData !== undefined) {
    // `false` shadows an inherited toJSON, which JSON.stringify then ignores.
    Object.defineProperty(ExtendedErrorImpl.prototype, 'toJSON', {
      value: options.exposeData ? toJSON : undefined,
      enumerable: false,
      writable: true,
      configurable: true,
    });
  }

  return ExtendedErrorImpl as unknown as ExtendedErrorConstructor;
}

export default extendError;
