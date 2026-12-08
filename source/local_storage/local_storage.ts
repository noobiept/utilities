/**
 * Returns the value that was saved in the `localStorage` (with `saveObject`, as json).
 * Returns the `fallback` (`null` by default) if the key doesn't exist, the saved data isn't valid json, or the storage can't be used (like when the browser blocks it).
 */
export function getObject<T = any>(key: string): T | null;
export function getObject<T>(key: string, fallback: T): T;
export function getObject<T>(key: string, fallback: T | null = null) {
    try {
        const value = localStorage.getItem(key);

        return value === null ? fallback : (JSON.parse(value) as T);
    } catch {
        return fallback;
    }
}

/**
 * Saves in the `localStorage` a json string representation of the `value`.
 *
 * A value that has no json (like `undefined`, or a function) removes the key like `removeObject` does, so `getObject` returns the fallback.
 *
 * @return If it was saved (it isn't when the storage is full, or it can't be used, like when the browser blocks it).
 * @throws If the value can't be converted to json (like with a circular reference, or a `BigInt`).
 */
export function saveObject(key: string, value: any) {
    const json: string | undefined = JSON.stringify(value);

    // regression: it saved the string "undefined", which isn't json
    if (json === undefined) {
        return removeObject(key);
    }

    try {
        localStorage.setItem(key, json);
        return true;
    } catch {
        return false;
    }
}

/**
 * Removes the value that was saved in the `localStorage` (with `saveObject`), so `getObject` returns the fallback.
 *
 * @return If it was removed, or there was nothing saved (it isn't removed when the storage can't be used, like when the browser blocks it).
 */
export function removeObject(key: string) {
    try {
        localStorage.removeItem(key);
        return true;
    } catch {
        return false;
    }
}
