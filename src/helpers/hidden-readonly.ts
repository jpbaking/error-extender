export function hiddenReadOnly(obj: object, key: PropertyKey, value: unknown): void {
  Object.defineProperty(obj, key, {
    value,
    enumerable: false,
    writable: false,
    configurable: false,
  });
}
