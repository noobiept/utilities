import { describe, test, expect, expectTypeOf } from "vitest";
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
