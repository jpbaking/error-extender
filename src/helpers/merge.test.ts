import { describe, it, expect } from 'vitest';
import { clone, isPlainObject, merge } from './merge';

describe('isPlainObject', () => {
  it('returns true for plain objects', () => {
    expect(isPlainObject({})).toBe(true);
    expect(isPlainObject({ a: 1 })).toBe(true);
  });

  it('returns false for non-plain values', () => {
    expect(isPlainObject(null)).toBe(false);
    expect(isPlainObject(undefined)).toBe(false);
    expect(isPlainObject([])).toBe(false);
    expect(isPlainObject(new Date())).toBe(false);
    expect(isPlainObject(new Error())).toBe(false);
    expect(isPlainObject('string')).toBe(false);
    expect(isPlainObject(42)).toBe(false);
  });
});

describe('merge', () => {
  it('shallowly merges non-overlapping keys', () => {
    expect(merge({ a: 1 }, { b: 2 })).toEqual({ a: 1, b: 2 });
  });

  it('later objects overwrite scalar values', () => {
    expect(merge({ a: 1 }, { a: 2 })).toEqual({ a: 2 });
  });

  it('deeply merges nested plain objects', () => {
    expect(
      merge({ a: { x: 1, y: 2 } }, { a: { y: 99, z: 3 } })
    ).toEqual({ a: { x: 1, y: 99, z: 3 } });
  });

  it('merges more than two objects left-to-right', () => {
    expect(merge({ a: 1 }, { b: 2 }, { a: 9, c: 3 })).toEqual({ a: 9, b: 2, c: 3 });
  });

  it('skips __proto__ keys at every level', () => {
    const hostile = JSON.parse('{"__proto__":{"admin":true},"a":{"__proto__":{"admin":true},"b":1}}');
    const result = merge({ a: { c: 2 } }, hostile) as { admin?: boolean; a: { admin?: boolean } };
    expect(result.admin).toBeUndefined();
    expect(result.a.admin).toBeUndefined();
    expect(result).toEqual({ a: { b: 1, c: 2 } });
  });
});

describe('clone', () => {
  it('copies nested plain objects and arrays', () => {
    const source = { a: { b: [1, { c: 2 }] } };
    const copy = clone(source);
    expect(copy).toEqual(source);
    expect(copy.a).not.toBe(source.a);
    expect(copy.a.b).not.toBe(source.a.b);
    expect(copy.a.b[1]).not.toBe(source.a.b[1]);
  });

  it('keeps other values by reference', () => {
    const source = { date: new Date(), fn: () => 1, nothing: null };
    const copy = clone(source);
    expect(copy.date).toBe(source.date);
    expect(copy.fn).toBe(source.fn);
    expect(copy.nothing).toBeNull();
  });

  it('handles circular references', () => {
    const source: { self?: unknown; list: unknown[] } = { list: [] };
    source.self = source;
    source.list.push(source.list);
    const copy = clone(source);
    expect(copy.self).toBe(copy);
    expect(copy.list[0]).toBe(copy.list);
  });

  it('skips __proto__ keys', () => {
    const copy = clone(JSON.parse('{"__proto__":{"admin":true},"a":1}'));
    expect(copy.admin).toBeUndefined();
    expect(copy).toEqual({ a: 1 });
  });
});
