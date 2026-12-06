import { describe, test, expect, expectTypeOf } from "vitest";
import fc from "fast-check";
import { shuffle } from "./array.js";

describe("shuffle", () => {
    test("with valid arguments.", () => {
        const test = [1, 2, 3, 4];
        const shuffled = shuffle(test);

        // in place
        expect(shuffled).toBe(test);

        // the same values (just on different order)
        expect([...test].sort()).toEqual([1, 2, 3, 4]);
    });

    test("Keeps the type of the elements (regression: it returned 'any[]').", () => {
        expectTypeOf(shuffle(["a", "b"])).toEqualTypeOf<string[]>();
        expectTypeOf(shuffle([{ id: 1 }])).toEqualTypeOf<{ id: number }[]>();
    });
});

describe("properties", () => {
    test("'shuffle' keeps the same elements (maybe in another order), in the same array.", () => {
        fc.assert(
            fc.property(fc.array(fc.integer()), (values) => {
                const array = values.slice();
                const byValue = (a: number, b: number) => a - b;

                expect(shuffle(array)).toBe(array);
                expect(array.slice().sort(byValue)).toEqual(
                    values.slice().sort(byValue)
                );
            })
        );
    });
});
