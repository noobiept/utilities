/**
 * Returns a deep clone/copy of the value, with `structuredClone` (so a `Date`, `Map`, `Set`, `RegExp`, typed array, and circular references are copied as well).
 *
 * @throws A `DataCloneError` `DOMException` if the value has something that can't be cloned (like a function, or a DOM element).
 */
export function deepClone<T>(value: T): T {
    return structuredClone(value);
}
