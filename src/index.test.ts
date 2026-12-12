import { types } from 'node:util';
import { describe, it, expect } from 'vitest';
import { extendError } from './index';
import { hiddenReadOnly } from './helpers/hidden-readonly';

describe('extendError', () => {
  it('sets the error name', () => {
    const NError = extendError('NError');
    expect(NError.name).toBe('NError');
    expect(NError.prototype.name).toBe('NError');
    expect(new NError().name).toBe('NError');
  });

  it('produces instances that are instanceof Error', () => {
    const NError = extendError('NError');
    expect(new NError()).toBeInstanceOf(Error);
  });

  it('applies defaultMessage and defaultData', () => {
    const NError = extendError('NError', {
      defaultMessage: 'default message',
      defaultData: 'default data',
    });
    expect(NError.defaultMessage).toBe('default message');
    expect(NError.defaultData).toBe('default data');
    expect(new NError().message).toBe('default message');
    expect(new NError().data).toBe('default data');
  });

  it('extends a parent error', () => {
    const NError = extendError('NError');
    const SError = extendError('SError', { parent: NError });
    expect(new SError()).toBeInstanceOf(NError);
    expect(new SError()).toBeInstanceOf(Error);
  });

  it('overrides message via constructor options (m alias)', () => {
    const NError = extendError('NError', { defaultMessage: 'default message' });
    expect(new NError().message).toBe('default message');
    expect(new NError({ m: 'the message' }).message).toBe('the message');
    expect(new NError({ message: 'also works' }).message).toBe('also works');
  });

  it('sets data, merging with defaultData when both are plain objects', () => {
    const NError = extendError('NError', {
      defaultData: { status: 400, body: { status: 'fail', data: { username: 'cannot be blank' } } },
    });
    const SError = extendError('SError', {
      parent: NError,
      defaultData: { status: 404, body: { data: { username: 'not found' } } },
    });

    expect(new NError({ d: 'scalar' }).data).toBe('scalar');
    expect(new NError({ data: { status: 404, body: { status: 'error' } } }).data).toEqual({
      status: 404,
      body: { status: 'error', data: { username: 'cannot be blank' } },
    });
    expect(new SError().data).toEqual({
      status: 404,
      body: { status: 'fail', data: { username: 'not found' } },
    });
  });

  it('attaches cause and appends its stack', () => {
    const NError = extendError('NError');
    const SError = extendError('SError', { parent: NError });

    const root = new Error('the root error');
    const first = new SError({ c: root, message: 'first wrapper' });
    const last = new NError({ cause: first, message: 'last wrapper' });

    expect(last.message).toBe('last wrapper');
    expect(last.cause?.message).toBe('first wrapper');
    expect((last.cause as typeof first).cause?.message).toBe('the root error');

    const firstParts = first.stack!.split('Caused by: ');
    expect(firstParts).toHaveLength(2);
    expect(firstParts[0].split('\n')[0]).toBe('SError: first wrapper');
    expect(firstParts[1].split('\n')[0]).toBe('Error: the root error');

    const lastParts = last.stack!.split('Caused by: ');
    expect(lastParts).toHaveLength(3);
    expect(lastParts[0].split('\n')[0]).toBe('NError: last wrapper');
    expect(lastParts[1].split('\n')[0]).toBe('SError: first wrapper');
    expect(lastParts[2].split('\n')[0]).toBe('Error: the root error');
  });

  it('handles causes without a stack', () => {
    const NError = extendError('NError');
    const root = new Error('the root error');
    hiddenReadOnly(root, 'stack', undefined);

    const wrapped = new NError({ c: root, message: 'wrapper' });
    const parts = wrapped.stack!.split('Caused by: ');
    expect(parts).toHaveLength(2);
    expect(parts[0].split('\n')[0]).toBe('NError: wrapper');
    expect(parts[1]).toBe('Error: the root error');
  });

  it('throws when name is blank', () => {
    expect(() => extendError('')).toThrow(TypeError);
    expect(() => extendError('  ')).toThrow(TypeError);
  });

  it('throws when parent is not an Error constructor', () => {
    expect(() => extendError('X', { parent: Date as unknown as new () => Error })).toThrow(TypeError);
  });

  it('throws when cause is not an Error instance', () => {
    const NError = extendError('NError');
    expect(() => new NError({ cause: 'oops' as unknown as Error })).toThrow(TypeError);
  });

  it('produces genuine native errors', () => {
    const NError = extendError('NError');
    const SError = extendError('SError', { parent: NError });
    for (const err of [new NError(), new SError({ cause: new Error('root') })]) {
      expect(types.isNativeError(err)).toBe(true);
      expect(Object.prototype.toString.call(err)).toBe('[object Error]');
    }
  });

  it('keeps message, cause and the Caused by chain through structuredClone', () => {
    const NError = extendError('NError');
    const err = new NError({ message: 'wrapper', cause: new Error('the root error') });
    const clone = structuredClone(err);
    expect(clone).toBeInstanceOf(Error);
    expect(clone.message).toBe('wrapper');
    expect((clone.cause as Error).message).toBe('the root error');
    expect(clone.stack).toContain('Caused by: Error: the root error');
  });

  it('starts the stack at the caller, not library internals', () => {
    const NError = extendError('NError');
    const SError = extendError('SError', { parent: NError });
    const TError = extendError('TError', { parent: SError });
    for (const err of [new NError(), new TError()]) {
      expect(err.stack!.split('\n')[1]).toContain('index.test.ts');
    }
  });

  it('keeps message, data and cause read-only', () => {
    const NError = extendError('NError');
    const err = new NError({ message: 'm', data: 1, cause: new Error('c') });
    for (const key of ['message', 'data', 'cause', 'stack']) {
      expect(Object.getOwnPropertyDescriptor(err, key)).toMatchObject({
        enumerable: false,
        writable: false,
        configurable: false,
      });
    }
  });

  it('calls a custom parent constructor with (message, { cause })', () => {
    class LegacyError extends Error {
      readonly received: unknown[];
      constructor(...args: unknown[]) {
        super(...(args as [string, ErrorOptions]));
        this.received = args;
      }
    }
    const NError = extendError('NError', { parent: LegacyError });
    const cause = new Error('root');

    const err = new NError({ message: 'wrapper', cause }) as unknown as LegacyError;
    expect(err).toBeInstanceOf(LegacyError);
    expect(err.received).toEqual(['wrapper', { cause }]);
    expect((new NError() as unknown as LegacyError).received).toEqual(['', undefined]);
  });

  it('can be extended with class syntax', () => {
    const NError = extendError('NError', {
      defaultMessage: 'parent default',
      defaultData: { status: 500, code: 'E_PARENT' },
    });
    class HttpError extends NError {
      readonly retryable = true;
    }

    const err = new HttpError({ data: { status: 504, code: 'E_PARENT' } });
    expect(err).toBeInstanceOf(NError);
    expect(types.isNativeError(err)).toBe(true);
    expect(err.retryable).toBe(true);
    expect(err.message).toBe('parent default');
    expect(err.data).toEqual({ status: 504, code: 'E_PARENT' });
    expect(err.stack!.split('\n')[1]).toContain('index.test.ts');
  });
});
