import { describe, test, expect, expectTypeOf, afterEach, vi } from "vitest";
import { getObject, removeObject, saveObject } from "./local_storage.js";

describe("Local Storage", () => {
    afterEach(() => {
        vi.restoreAllMocks();
        localStorage.clear();
    });

    test("Trying to get a key that doesn't exist should return null (or the fallback).", () => {
        expect(getObject("doesn't exist")).toBeNull();
        expect(getObject("doesn't exist", { level: 1 })).toEqual({ level: 1 });
    });

    test("Corrupted data (invalid json) should return null (or the fallback) instead of throwing.", () => {
        const key = "corrupted";
        localStorage.setItem(key, "{ not valid json");

        expect(getObject(key)).toBeNull();
        expect(getObject(key, [])).toEqual([]);
    });

    test("with valid arguments.", () => {
        const key = "test";
        const testValues = [4, "hi there", { one: 2, three: [4, 5] }, null];

        testValues.forEach((value) => {
            expect(saveObject(key, value)).toBe(true);
            const returnedValue = getObject(key, "fallback");

            expect(returnedValue).toStrictEqual(value);
        });
    });

    test("The value's type comes from the fallback (or the type argument).", () => {
        expectTypeOf(getObject("a", 0)).toEqualTypeOf<number>();
        expectTypeOf(getObject<string[]>("a")).toEqualTypeOf<string[] | null>();
        expectTypeOf(getObject("a")).toBeAny();
    });

    test("When the storage can't be used (the browser blocks it), getting returns the fallback and saving returns false (regression: they threw).", () => {
        const blocked = new DOMException(
            "The storage is blocked.",
            "SecurityError"
        );
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw blocked;
        });
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw blocked;
        });

        expect(getObject("key")).toBeNull();
        expect(getObject("key", 5)).toBe(5);
        expect(saveObject("key", 1)).toBe(false);

        // or removing it
        vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
            throw blocked;
        });
        expect(saveObject("key", undefined)).toBe(false);
    });

    test("When the storage is full, saving returns false (regression: it threw).", () => {
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new DOMException(
                "The storage is full.",
                "QuotaExceededError"
            );
        });

        expect(saveObject("key", "a lot of data")).toBe(false);
    });

    test("A value that has no json (like 'undefined', or a function) removes the key, so getting it returns the fallback (regression: it saved the string \"undefined\").", () => {
        for (const value of [undefined, () => 1, Symbol("a")]) {
            saveObject("key", { level: 1 });

            expect(saveObject("key", value)).toBe(true);
            expect(localStorage.getItem("key")).toBeNull();
            expect(getObject("key", "fallback")).toBe("fallback");
        }
    });

    test("'removeObject' removes a saved value, so getting it returns the fallback.", () => {
        saveObject("key", { level: 1 });
        saveObject("other", 2);

        expect(removeObject("key")).toBe(true);
        expect(getObject("key", "fallback")).toBe("fallback");
        expect(getObject("other")).toBe(2);

        // there's nothing to remove anymore, which isn't a failure
        expect(removeObject("key")).toBe(true);
    });

    test("'removeObject' returns false when the storage can't be used (the browser blocks it).", () => {
        vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
            throw new DOMException("The storage is blocked.", "SecurityError");
        });

        expect(removeObject("key")).toBe(false);
    });

    test("A value that can't be converted to json still throws (it's not a storage problem).", () => {
        const circular: Record<string, unknown> = {};
        circular.self = circular;

        expect(() => saveObject("key", circular)).toThrow(TypeError);
        expect(() => saveObject("key", 1n)).toThrow(TypeError);
    });
});
