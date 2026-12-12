import { hiddenReadOnly } from './helpers/hidden-readonly';
import { isPlainObject, merge } from './helpers/merge';

export interface ExtendOptions<TData = unknown> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  parent?: new (...args: any[]) => Error;
  defaultMessage?: string;
  defaultData?: TData;
}

export interface ErrorConstructorOptions<TData = unknown> {
  message?: string;
  /** Alias for `message` */
  m?: string;
  data?: TData;
  /** Alias for `data` */
  d?: TData;
  cause?: Error;
  /** Alias for `cause` */
  c?: Error;
}

export interface ExtendedError<TData = unknown> extends Error {
  readonly data?: TData;
  readonly cause?: Error;
}

export interface ExtendedErrorConstructor<TData = unknown> {
  new (options?: ErrorConstructorOptions<TData>): ExtendedError<TData>;
  readonly defaultMessage?: string;
  readonly defaultData?: TData;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyErrorConstructor = new (...args: any[]) => Error;

interface ErrorDefaults {
  defaultMessage?: string;
  defaultData?: unknown;
}

// Classes made by extendError take an options object, not (message, options),
// so a child of one must forward its arguments unchanged.
const extendedClasses = new WeakSet<AnyErrorConstructor>();

function createRootClass(Parent: AnyErrorConstructor): AnyErrorConstructor {
  return class extends Parent {
    constructor(opts: ErrorConstructorOptions = {}) {
      // new.target is the most-derived class, so its defaults win.
      const { defaultMessage, defaultData } = new.target as ErrorDefaults;

      const cause = opts.c ?? opts.cause;
      if (cause !== undefined && !(cause instanceof Error)) {
        throw new TypeError('`cause` must be a valid Error instance');
      }

      const message = opts.m || opts.message || defaultMessage || '';
      super(message, cause === undefined ? undefined : { cause });
      hiddenReadOnly(this, 'message', message);

      const rawData = opts.d ?? opts.data;
      let data: unknown;
      if (isPlainObject(rawData) && isPlainObject(defaultData)) {
        data = merge(defaultData, rawData);
      } else if (rawData !== undefined) {
        data = rawData;
      } else {
        data = defaultData;
      }
      hiddenReadOnly(this, 'data', data);

      if (cause !== undefined) {
        hiddenReadOnly(this, 'cause', cause);
        const causedBy = cause.stack ?? cause.toString();
        hiddenReadOnly(this, 'stack', `${this.stack}\nCaused by: ${causedBy}`);
      }
    }
  };
}

export function extendError<TData = unknown>(
  name: string,
  options: ExtendOptions<TData> = {}
): ExtendedErrorConstructor<TData> {
  if (typeof name !== 'string' || !name.trim()) {
    throw new TypeError('`name` must be a non-blank string');
  }

  const Parent: AnyErrorConstructor = options.parent ?? Error;
  if (Parent !== Error && !(Parent.prototype instanceof Error)) {
    throw new TypeError('`options.parent` must be an Error constructor');
  }

  // Resolve defaultMessage: use child's if provided, else inherit parent's
  const parentDefaultMessage = (Parent as { defaultMessage?: string }).defaultMessage;
  const defaultMessage =
    typeof options.defaultMessage === 'string' && options.defaultMessage.trim()
      ? options.defaultMessage
      : parentDefaultMessage;

  // Resolve defaultData: deep-merge with parent's if both are plain objects
  const parentDefaultData = (Parent as { defaultData?: TData }).defaultData;
  const defaultData: TData | undefined =
    isPlainObject(options.defaultData) && isPlainObject(parentDefaultData)
      ? (merge(
          parentDefaultData as Record<string, unknown>,
          options.defaultData as Record<string, unknown>
        ) as TData)
      : options.defaultData;

  const ExtendedErrorImpl = extendedClasses.has(Parent)
    ? class extends Parent {}
    : createRootClass(Parent);
  extendedClasses.add(ExtendedErrorImpl);

  Object.defineProperty(ExtendedErrorImpl, 'name', { value: name, configurable: true });
  Object.defineProperty(ExtendedErrorImpl.prototype, 'name', {
    value: name,
    enumerable: false,
    writable: false,
    configurable: false,
  });
  Object.defineProperty(ExtendedErrorImpl, 'defaultMessage', {
    value: defaultMessage,
    enumerable: false,
    writable: false,
    configurable: false,
  });
  Object.defineProperty(ExtendedErrorImpl, 'defaultData', {
    value: defaultData,
    enumerable: false,
    writable: false,
    configurable: false,
  });

  return ExtendedErrorImpl as unknown as ExtendedErrorConstructor<TData>;
}

export default extendError;
