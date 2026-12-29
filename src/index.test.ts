import { inspect, types } from 'node:util';
import { runInNewContext } from 'node:vm';
import { describe, it, expect, vi } from 'vitest';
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
    expect(last.cause).toBe(first);
    expect(first.cause).toBe(root);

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

  it('prints each cause once when native errors sit between generated ones', () => {
    const NError = extendError('NError');
    const root = new Error('root');
    const inner = new NError({ message: 'inner', cause: new Error('native', { cause: root }) });
    const outer = new NError({ message: 'outer', cause: new Error('middle', { cause: inner }) });
    expect(outer.stack!.split('\n').filter((line) => !line.trim().startsWith('at '))).toEqual([
      'NError: outer',
      'Caused by: Error: middle',
      'Caused by: NError: inner',
      'Caused by: Error: native',
      'Caused by: Error: root',
    ]);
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

  it('accepts any thrown value as cause', () => {
    const NError = extendError('NError');
    const foreign: unknown = runInNewContext('new TypeError("other realm")');
    expect(foreign).not.toBeInstanceOf(Error);

    for (const [cause, text] of [
      ['a string', 'a string'],
      [0, '0'],
      [{ code: 1 }, '[object Object]'],
      [Object.create(null), '[object Object]'],
      [foreign, 'TypeError: other realm'],
    ]) {
      const err = new NError({ message: 'wrapper', cause });
      expect(err.cause).toBe(cause);
      expect(err.stack!.split('Caused by: ')[1].split('\n')[0]).toBe(text);
    }
  });

  it('adds no Caused by section for a null or undefined cause', () => {
    const NError = extendError('NError');
    expect(new NError({ cause: null }).cause).toBeNull();
    expect(new NError({ cause: null }).stack).not.toContain('Caused by');
    expect('cause' in new NError({ cause: undefined })).toBe(false);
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

  it('lets a class-syntax subclass set its own name', () => {
    const NError = extendError('NError');
    class Assigned extends NError {
      constructor(options?: ConstructorParameters<typeof NError>[0]) {
        super(options);
        this.name = 'Assigned';
      }
    }
    const err = new Assigned({ message: 'm', cause: new Error('root') });
    expect(err.name).toBe('Assigned');
    expect(String(err)).toBe('Assigned: m');
    expect(new NError().name).toBe('NError');
  });

  it('inherits defaultData when the child sets none', () => {
    const NError = extendError('NError', { defaultData: { status: 500 } });
    const SError = extendError('SError', { parent: NError });
    const TError = extendError('TError', { parent: SError });
    expect(TError.defaultData).toEqual({ status: 500 });
    expect(new TError().data).toEqual({ status: 500 });
    expect(new TError({ data: { status: 404 } }).data).toEqual({ status: 404 });

    const Scalar = extendError('Scalar', { defaultData: 'parent data' });
    expect(new (extendError('Child', { parent: Scalar }))().data).toBe('parent data');
  });

  it('lets a child replace inherited defaultData with null', () => {
    const NError = extendError('NError', { defaultData: { status: 500 } });
    expect(new (extendError('SError', { parent: NError, defaultData: null }))().data).toBeNull();
  });

  it('extends a class-syntax subclass of a generated class', () => {
    const NError = extendError('NError', { defaultData: { status: 500 } });
    class Middle extends NError {
      readonly retryable = true;
    }
    const SError = extendError('SError', { parent: Middle });
    const cause = new Error('root');

    const err = new SError({ message: 'boom', data: { status: 404 }, cause });
    expect(err).toBeInstanceOf(Middle);
    expect((err as unknown as Middle).retryable).toBe(true);
    expect(err.message).toBe('boom');
    expect(err.data).toEqual({ status: 404 });
    expect(err.cause).toBe(cause);
    expect(err.stack!.split('Caused by: ')).toHaveLength(2);
  });

  it('extends a class made by another copy of the library', async () => {
    const NError = extendError('NError', { defaultData: { status: 500 } });
    vi.resetModules();
    const other = await import('./index');
    expect(other.extendError).not.toBe(extendError);

    const SError = other.extendError('SError', { parent: NError });
    const err = new SError({ message: 'boom', data: { status: 404 }, cause: new Error('root') });
    expect(err).toBeInstanceOf(NError);
    expect(err.message).toBe('boom');
    expect(err.data).toEqual({ status: 404 });
    expect(err.stack!.split('Caused by: ')).toHaveLength(2);
  });

  it('gives each instance its own copy of the defaults', () => {
    const NError = extendError('NError', { defaultData: { status: 500, tags: ['a'], body: { x: 1 } } });
    const first = new NError();
    first.data!.status = 1;
    first.data!.tags.push('b');
    const second = new NError({ data: { status: 404 } });
    second.data!.body.x = 2;

    expect(NError.defaultData).toEqual({ status: 500, tags: ['a'], body: { x: 1 } });
    expect(new NError().data).toEqual({ status: 500, tags: ['a'], body: { x: 1 } });
  });

  it('keeps data out of serialized output by default', () => {
    const err = new (extendError('NError'))({ message: 'm', data: { secret: 1 } });
    expect(Object.keys(err)).toEqual([]);
    expect(JSON.stringify(err)).toBe('{}');
    expect(inspect(err)).not.toContain('secret');
  });

  it('exposes data when asked, and lets children inherit or undo that', () => {
    const NError = extendError('NError', { exposeData: true });
    const SError = extendError('SError', { parent: NError });
    const Hidden = extendError('Hidden', { parent: SError, exposeData: false });
    const options = { message: 'm', data: { id: 7 } };

    const err = new SError(options);
    expect(Object.keys(err)).toEqual(['data']);
    expect(inspect(err)).toContain('id: 7');
    expect(JSON.parse(JSON.stringify(err))).toEqual({ name: 'SError', message: 'm', data: { id: 7 } });
    expect(Object.keys(new SError())).toEqual([]);

    expect(Object.keys(new Hidden(options))).toEqual([]);
    expect(JSON.stringify(new Hidden(options))).toBe('{}');
  });

  describe('with an AggregateError parent', () => {
    const BatchError = extendError('BatchError', { parent: AggregateError });

    it('passes message, errors and cause to the right places', () => {
      const errors = [new Error('first'), 'second'];
      const cause = new Error('root');
      const err = new BatchError({ message: 'abc', errors: new Set(errors), cause, data: 1 });
      expect(err).toBeInstanceOf(AggregateError);
      expect(types.isNativeError(err)).toBe(true);
      expect(err.message).toBe('abc');
      expect(err.errors).toEqual(errors);
      expect(err.cause).toBe(cause);
      expect(err.data).toBe(1);
      expect(Object.keys(err)).toEqual([]);
    });

    it('has an empty list when no errors are given', () => {
      expect(new BatchError({ message: 'abc' }).errors).toEqual([]);
      expect(new BatchError({ message: 'abc' }).stack).not.toContain('Error 1 of');
      expect(new BatchError().errors).toEqual([]);
    });

    it('prints the errors in the stack, before the cause', () => {
      const inner = new (extendError('Inner'))({ message: 'first', cause: new Error('inner root') });
      const err = new BatchError({ message: 'm', errors: [inner, 'second'], cause: new Error('root') });
      const lines = err.stack!.split('\n');
      expect(lines[0]).toBe('BatchError: m');
      expect(lines[1]).toContain('index.test.ts');
      expect(lines.filter((line) => !line.trim().startsWith('at '))).toEqual([
        'BatchError: m',
        '  Error 1 of 2: Inner: first',
        '  Caused by: Error: inner root',
        '  Error 2 of 2: second',
        'Caused by: Error: root',
      ]);
    });

    it('prints the errors of an AggregateError cause exactly once', () => {
      const count = (text: string | undefined) => text!.split('Error 1 of 1: Error: inner').length - 1;
      const errors = [new Error('inner')];
      const NError = extendError('NError');
      class Sub extends BatchError {}
      for (const cause of [
        new AggregateError(errors, 'native'),
        new BatchError({ message: 'own', errors }),
        new Sub({ message: 'sub', errors }),
      ]) {
        const err = new NError({ message: 'm', cause });
        expect(count(err.stack)).toBe(1);
        expect(count(new NError({ message: 'outer', cause: err }).stack)).toBe(1);
      }
    });

    it('works through child and class-syntax subclasses', () => {
      const Child = extendError('Child', { parent: BatchError });
      class Sub extends BatchError {}
      for (const err of [new Child({ errors: [1] }), new Sub({ errors: [1] })]) {
        expect(err.errors).toEqual([1]);
        expect(err.stack).toContain('Error 1 of 1: 1');
      }
    });

    it('still calls a custom AggregateError subclass with (message, options)', () => {
      class Custom extends AggregateError {
        constructor(message: string, options?: ErrorOptions) {
          super(['preset'], message, options);
        }
      }
      const NError = extendError('NError', { parent: Custom });
      expect(new NError({ message: 'm' }).message).toBe('m');
      expect(new NError({ message: 'm' }).errors).toEqual(['preset']);
      expect(new NError({ message: 'm', errors: ['given'] }).errors).toEqual(['given']);
    });

    it('ignores errors on classes with other parents', () => {
      const err = new (extendError('NError'))({ errors: ['x'] } as object);
      expect('errors' in err).toBe(false);
      expect(err.stack).not.toContain('Error 1 of');
    });
  });
});
