import { runInNewContext } from 'node:vm';
import { describe, it, expect } from 'vitest';
import { describeCause, describeErrors, listErrors } from './describe-errors';

describe('listErrors', () => {
  it('copies any iterable', () => {
    const source = [1, 2];
    expect(listErrors(source)).toEqual([1, 2]);
    expect(listErrors(source)).not.toBe(source);
    expect(listErrors(new Set([1, 2]))).toEqual([1, 2]);
  });

  it('treats null and undefined as an empty list', () => {
    expect(listErrors(null)).toEqual([]);
    expect(listErrors(undefined)).toEqual([]);
  });

  it('wraps anything that is not a list', () => {
    const error = new Error('x');
    expect(listErrors(error)).toEqual([error]);
    expect(listErrors('abc')).toEqual(['abc']);
  });

  it('does not throw when reading the list fails', () => {
    const broken = {
      *[Symbol.iterator]() {
        yield 1;
        throw new Error('broken');
      },
    };
    const result = listErrors(broken);
    expect(result).toHaveLength(1);
    // Not toEqual, which would iterate the broken value itself.
    expect(result[0]).toBe(broken);
  });
});

describe('describeErrors', () => {
  it('returns nothing for an empty list', () => {
    expect(describeErrors([])).toBe('');
  });

  it('prints at most ten errors', () => {
    const numbers = (length: number) => Array.from({ length }, (_, i) => i);
    expect(describeErrors(numbers(10)).split('\n')).toHaveLength(11);
    expect(describeErrors(numbers(10))).not.toContain('more');
    const text = describeErrors(numbers(12));
    expect(text).toContain('Error 10 of 12: 9');
    expect(text).not.toContain('Error 11 of 12');
    expect(text).toMatch(/\n {2}\.\.\. and 2 more$/);
  });
});

describe('describeCause', () => {
  const withoutFrames = (text: string) =>
    text.split('\n').filter((line) => !line.trim().startsWith('at '));

  it('adds the errors a native AggregateError leaves out, at every level', () => {
    const inner = new AggregateError([new Error('deep')], 'inner');
    const outer = new AggregateError([inner, 'text'], 'outer');
    expect(outer.stack).not.toContain('deep');
    expect(withoutFrames(describeCause(outer))).toEqual([
      'AggregateError: outer',
      '  Error 1 of 2: AggregateError: inner',
      '    Error 1 of 1: Error: deep',
      '  Error 2 of 2: text',
    ]);
  });

  it('recognizes an AggregateError from another realm', () => {
    const foreign: unknown = runInNewContext('new AggregateError([new Error("far")], "m")');
    expect(foreign).not.toBeInstanceOf(AggregateError);
    expect(describeCause(foreign)).toContain('Error 1 of 1: Error: far');
  });

  it('leaves other errors that have an errors list alone', () => {
    const error = Object.assign(new Error('invalid'), { errors: [{ field: 'x' }] });
    expect(describeCause(error)).toBe(error.stack);
  });

  it('stops at a list that contains itself', () => {
    const error = new AggregateError([], 'loop');
    error.errors.push(error, error);
    expect(withoutFrames(describeCause(error))).toEqual([
      'AggregateError: loop',
      '  Error 1 of 2: AggregateError: loop',
      '  Error 2 of 2: AggregateError: loop',
    ]);
  });

  it('follows native causes, which stacks leave out', () => {
    const root = new AggregateError([new Error('listed', { cause: 'why' })], 'root');
    const error = new Error('top', { cause: new Error('mid', { cause: root }) });
    expect(withoutFrames(describeCause(error))).toEqual([
      'Error: top',
      'Caused by: Error: mid',
      'Caused by: AggregateError: root',
      '  Error 1 of 1: Error: listed',
      '  Caused by: why',
    ]);
  });

  it('does not repeat a cause the stack already shows', () => {
    const error = new Error('top', { cause: new Error('root') });
    error.stack += '\nCaused by: Error: root';
    expect(describeCause(error)).toBe(error.stack);
  });

  it('skips null causes and cause() methods', () => {
    for (const cause of [null, undefined, () => new Error('root')]) {
      const error = new Error('top', { cause });
      expect(describeCause(error)).toBe(error.stack);
    }
  });

  it('stops at causes that form a loop', () => {
    const first = new Error('first');
    const second = new Error('second', { cause: first });
    first.cause = second;
    expect(withoutFrames(describeCause(first))).toEqual([
      'Error: first',
      'Caused by: Error: second',
      'Caused by: Error: first',
    ]);
  });

  it('keeps the stack when reading the list fails', () => {
    const error = new AggregateError([], 'm');
    Object.defineProperty(error, 'errors', {
      get() {
        throw new Error('broken');
      },
    });
    expect(describeCause(error)).toBe(error.stack);
  });
});
