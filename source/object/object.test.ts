// @vitest-environment node
// (jsdom's 'structuredClone' isn't the native one: its typed arrays are from another realm, so they're never equal to the ones from the test)
import { describe, test, expect, expectTypeOf } from "vitest";
import fc from "fast-check";
import { deepClone } from "./object.js";

describe("deepClone", () => {
    test("with valid arguments.", () => {
        // clone of an array of numbers
        const test = [1, 2, 3];
        const copy = deepClone(test);

        test[0] = 4;

        expect(copy).not.toBe(test);
        expect(copy).toEqual([1, 2, 3]);

        // clone of an object
        const test2 = { one: 1, two: ["three", "four"] };
        const copy2 = deepClone(test2);

        test2.two.push("five");

        expect(copy2).toEqual({ one: 1, two: ["three", "four"] });
        expectTypeOf(copy2).toEqualTypeOf<typeof test2>();
    });

    test("Copies the values that json can't (regression: a date became a string, a map/set an empty object, and a circular reference threw).", () => {
        const value: Record<string, any> = {
            date: new Date(2026, 0, 1),
            map: new Map([["a", 1]]),
            set: new Set([1, 2]),
            regexp: /a+/g,
            missing: undefined,
            infinity: Infinity,
        };
        value.self = value;

        const copy = deepClone(value);

        expect(copy.date).toBeInstanceOf(Date);
        expect(copy.date).toEqual(value.date);
        expect(copy.date).not.toBe(value.date);
        expect(copy.map).toEqual(new Map([["a", 1]]));
        expect(copy.set).toEqual(new Set([1, 2]));
        expect(copy.regexp).toEqual(/a+/g);
        expect("missing" in copy).toBe(true);
        expect(copy.infinity).toBe(Infinity);
        expect(copy.self).toBe(copy);
    });

    test("Throws for what can't be cloned (instead of leaving it out).", () => {
        expect(() => deepClone({ callback: () => {} })).toThrow(
            expect.objectContaining({ name: "DataCloneError" })
        );
    });
});

describe("properties", () => {
    test("'deepClone' gives an equal copy (that doesn't share its objects) of the values that can be cloned.", () => {
        fc.assert(
            fc.property(
                fc.anything({
                    withBigInt: true,
                    withDate: true,
                    withMap: true,
                    withSet: true,
                    withTypedArray: true,
                    withSparseArray: true,
                    withBoxedValues: true,
                }),
                (value) => {
                    const copy = deepClone(value);

                    expect(copy).toEqual(value);
                    if (typeof value === "object" && value !== null) {
                        expect(copy).not.toBe(value);
                    }
                }
            )
        );
    });
});
