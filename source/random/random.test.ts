import { describe, test, expect, vi, afterEach } from "vitest";
import fc from "fast-check";
import { pickOne, pickN, weightedPick, seededRandom } from "./random.js";

afterEach(() => {
    vi.restoreAllMocks();
});

// the largest value 'Math.random()' can return
const LARGEST_RANDOM = 1 - 2 ** -53;

describe("pickOne", () => {
    test("returns an element from the array.", () => {
        const array = [1, 2, 3, 4];
        const result = pickOne(array);
        expect(array.includes(result!)).toBe(true);
    });

    test("returns undefined for an empty array.", () => {
        expect(pickOne([])).toBeUndefined();
    });

    test("returns the only element when the array has length 1.", () => {
        expect(pickOne(["only"])).toBe("only");
    });
});

describe("pickN", () => {
    test("returns 'n' distinct elements from the array.", () => {
        const array = [1, 2, 3, 4, 5];
        const result = pickN(array, 3);

        expect(result.length).toBe(3);
        // all picked elements come from the source array
        result.forEach((value) => expect(array.includes(value)).toBe(true));
        // no duplicates
        expect(new Set(result).size).toBe(result.length);
    });

    test("returns all elements (shuffled) when 'n' is greater than the array length.", () => {
        const array = [1, 2, 3];
        const result = pickN(array, 10);

        expect(result.length).toBe(3);
        expect(result.slice().sort()).toStrictEqual([1, 2, 3]);
    });

    test("returns an empty array when 'n' is less than 1.", () => {
        expect(pickN([1, 2, 3], 0)).toStrictEqual([]);
        expect(pickN([1, 2, 3], -5)).toStrictEqual([]);
    });

    test("returns an empty array when the source array is empty.", () => {
        expect(pickN([], 3)).toStrictEqual([]);
    });

    test("does not mutate the source array.", () => {
        const array = [1, 2, 3, 4, 5];
        const snapshot = array.slice();
        pickN(array, 2);
        expect(array).toStrictEqual(snapshot);
    });
});

describe("weightedPick", () => {
    test("only returns items whose weight is positive.", () => {
        const items = ["a", "b", "c"];
        const weights = [0, 1, 0];

        for (let i = 0; i < 50; i++) {
            expect(weightedPick(items, weights)).toBe("b");
        }
    });

    test("favours higher-weighted items over many samples.", () => {
        const items = ["rare", "common"];
        const weights = [1, 99];
        const counts: Record<string, number> = { rare: 0, common: 0 };

        for (let i = 0; i < 2000; i++) {
            counts[weightedPick(items, weights)!]++;
        }

        expect(counts.common).toBeGreaterThan(counts.rare);
    });

    test("returns undefined when both inputs are empty.", () => {
        expect(weightedPick([], [])).toBeUndefined();
    });

    test("returns undefined when the total weight is 0.", () => {
        expect(weightedPick(["a", "b"], [0, 0])).toBeUndefined();
        expect(weightedPick(["a", "b"], [-1, -2])).toBeUndefined();
    });

    test("treats negative weights as 0.", () => {
        const items = ["a", "b"];
        const weights = [-100, 1];

        for (let i = 0; i < 50; i++) {
            expect(weightedPick(items, weights)).toBe("b");
        }
    });

    test("falls back to the shorter length when item/weight counts differ.", () => {
        // weight for 'c' is ignored because items[] is shorter
        expect(weightedPick(["a", "b"], [0, 1, 100])).toBe("b");
    });

    test("returns the last item when the rounding leaves a bit of the roll (regression: it returned undefined).", () => {
        // with these weights, subtracting them one by one from the largest roll doesn't quite get below 0
        vi.spyOn(Math, "random").mockReturnValue(LARGEST_RANDOM);

        expect(weightedPick(["a", "b", "c", "d"], [0.4, 1 / 7, 0.3, 0])).toBe(
            "c"
        );
    });

    test("treats NaN weights as 0.", () => {
        for (let i = 0; i < 50; i++) {
            expect(weightedPick(["a", "b"], [NaN, 1])).toBe("b");
        }
    });

    test("picks between the items with an 'Infinity' weight (regression: it returned undefined).", () => {
        const items = ["a", "b", "c"];
        const weights = [Infinity, 1e300, Infinity];
        const random = vi.spyOn(Math, "random");

        random.mockReturnValue(0);
        expect(weightedPick(items, weights)).toBe("a");

        random.mockReturnValue(LARGEST_RANDOM);
        expect(weightedPick(items, weights)).toBe("c");
    });

    test("works with weights that add up past the largest number (regression: it returned undefined).", () => {
        const items = ["a", "b"];
        const weights = [Number.MAX_VALUE, Number.MAX_VALUE];
        const random = vi.spyOn(Math, "random");

        random.mockReturnValue(0.25);
        expect(weightedPick(items, weights)).toBe("a");

        random.mockReturnValue(0.75);
        expect(weightedPick(items, weights)).toBe("b");
    });
});

describe("seededRandom", () => {
    test("Its state can be saved and restored, then it continues with the same numbers.", () => {
        const rng = seededRandom(2026);
        rng.next();
        rng.int(1, 6);

        const state = rng.getState();
        const expected = [rng.next(), rng.int(1, 100), rng.float(0, 1)];

        rng.setState(state);
        expect([rng.next(), rng.int(1, 100), rng.float(0, 1)]).toEqual(
            expected
        );

        // as the seed of another generator
        const copy = seededRandom(state);
        expect([copy.next(), copy.int(1, 100), copy.float(0, 1)]).toEqual(
            expected
        );

        // it's a 32-bit unsigned integer (that can be saved as json)
        expect(Number.isInteger(state)).toBe(true);
        expect(state).toBeGreaterThanOrEqual(0);
        expect(state).toBeLessThan(2 ** 32);
        expect(JSON.parse(JSON.stringify(state))).toBe(state);
    });

    test("The state starts as the seed (as a 32-bit unsigned integer), and 'setState' takes the same values as the seed.", () => {
        expect(seededRandom(42).getState()).toBe(42);
        expect(seededRandom(-1).getState()).toBe(2 ** 32 - 1);
        expect(seededRandom(1.9).getState()).toBe(1);

        const rng = seededRandom(1);
        rng.setState(-1);
        expect(rng.getState()).toBe(2 ** 32 - 1);
        expect(rng.next()).toBe(seededRandom(-1).next());
    });

    test("produces the same sequence for the same seed.", () => {
        const a = seededRandom(42);
        const b = seededRandom(42);

        for (let i = 0; i < 10; i++) {
            expect(a.next()).toBe(b.next());
        }
    });

    test("produces different sequences for different seeds.", () => {
        const a = seededRandom(1);
        const b = seededRandom(2);

        // can't guarantee all values differ, but the first one should be plenty
        expect(a.next()).not.toBe(b.next());
    });

    test("next() returns floats in [0, 1).", () => {
        const rng = seededRandom(123);
        for (let i = 0; i < 100; i++) {
            const value = rng.next();
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThan(1);
        }
    });

    test("int() respects inclusive bounds.", () => {
        const rng = seededRandom(7);
        for (let i = 0; i < 100; i++) {
            const value = rng.int(-3, 3);
            expect(value).toBeGreaterThanOrEqual(-3);
            expect(value).toBeLessThanOrEqual(3);
            expect(Number.isInteger(value)).toBe(true);
        }
    });

    test("int() only returns integers when the limits aren't integers.", () => {
        const rng = seededRandom(7);
        for (let i = 0; i < 100; i++) {
            expect([1, 2]).toContain(rng.int(0.5, 2.5));
        }
    });

    test("int() clamps 'min' to 'max' when min > max (matches existing helpers).", () => {
        const rng = seededRandom(7);
        expect(rng.int(10, 5)).toBe(5);
    });

    test("float() returns values in the half-open range [min, max).", () => {
        const rng = seededRandom(7);
        for (let i = 0; i < 100; i++) {
            const value = rng.float(-2.5, 2.5);
            expect(value).toBeGreaterThanOrEqual(-2.5);
            expect(value).toBeLessThan(2.5);
        }
    });

    test("pickOne() returns elements from the array (or undefined when empty).", () => {
        const rng = seededRandom(99);
        const array = [10, 20, 30];

        for (let i = 0; i < 20; i++) {
            expect(array.includes(rng.pickOne(array)!)).toBe(true);
        }

        expect(rng.pickOne([])).toBeUndefined();
    });

    test("pickN() returns 'n' distinct elements without replacement.", () => {
        const rng = seededRandom(99);
        const array = [1, 2, 3, 4, 5];
        const result = rng.pickN(array, 3);

        expect(result.length).toBe(3);
        expect(new Set(result).size).toBe(3);
    });

    test("shuffle() preserves the elements but reorders them deterministically.", () => {
        const a = seededRandom(2026).shuffle([1, 2, 3, 4, 5]);
        const b = seededRandom(2026).shuffle([1, 2, 3, 4, 5]);

        expect(a).toStrictEqual(b);
        expect(a.slice().sort()).toStrictEqual([1, 2, 3, 4, 5]);
    });

    test("float() clamps 'min' to 'max' when min > max.", () => {
        const rng = seededRandom(7);
        expect(rng.float(10, 5)).toBe(5);
    });

    test("pickN() returns all elements when 'n' is greater than the array length.", () => {
        const rng = seededRandom(7);
        const result = rng.pickN([1, 2, 3], 10);

        expect(result.length).toBe(3);
        expect(result.slice().sort()).toStrictEqual([1, 2, 3]);
    });

    test("pickN() returns an empty array for invalid inputs.", () => {
        const rng = seededRandom(7);
        expect(rng.pickN([], 3)).toStrictEqual([]);
        expect(rng.pickN([1, 2, 3], 0)).toStrictEqual([]);
    });

    test("weightedPick() returns undefined when inputs are empty or all weights are 0.", () => {
        const rng = seededRandom(7);
        expect(rng.weightedPick([], [])).toBeUndefined();
        expect(rng.weightedPick(["a", "b"], [0, 0])).toBeUndefined();
    });

    test("gives the same results as before for a seed (so a saved seed keeps working across versions).", () => {
        const rng = seededRandom(2026);

        expect([rng.next(), rng.next()]).toStrictEqual([
            0.45540769933722913, 0.30849614599719644,
        ]);
        expect(rng.float(-5, 5)).toBe(1.611574492417276);
        expect([rng.int(1, 6), rng.int(1, 6), rng.int(1, 6)]).toStrictEqual([
            4, 1, 2,
        ]);
        expect(rng.pickOne(["a", "b", "c", "d"])).toBe("c");
        expect(rng.pickN([1, 2, 3, 4, 5, 6], 3)).toStrictEqual([3, 6, 4]);
        expect([
            rng.weightedPick(["a", "b", "c"], [1, 2, 3]),
            rng.weightedPick(["a", "b", "c"], [5, 0, 1]),
            rng.weightedPick(["a", "b", "c"], [0.1, 0.2, 0.7]),
        ]).toStrictEqual(["a", "a", "c"]);
        expect(rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8])).toStrictEqual([
            3, 2, 6, 5, 1, 8, 7, 4,
        ]);
    });

    test("weightedPick() is reproducible across two generators with the same seed.", () => {
        const items = ["a", "b", "c"];
        const weights = [1, 2, 3];

        const a = seededRandom(55);
        const b = seededRandom(55);

        for (let i = 0; i < 20; i++) {
            expect(a.weightedPick(items, weights)).toBe(
                b.weightedPick(items, weights)
            );
        }
    });
});

describe("properties", () => {
    const seed = fc.integer({ min: 0, max: 2 ** 32 - 1 });

    test("'seededRandom' continues with the same numbers from a saved state (or as the seed of another one).", () => {
        fc.assert(
            fc.property(seed, fc.nat({ max: 50 }), (s, skip) => {
                const random = seededRandom(s);

                for (let i = 0; i < skip; i++) {
                    random.next();
                }

                const state = random.getState();
                const next = [random.next(), random.next(), random.next()];

                random.setState(state);
                expect([random.next(), random.next(), random.next()]).toEqual(
                    next
                );
                expect(seededRandom(state).next()).toBe(next[0]);
                next.forEach((value) => {
                    expect(value).toBeGreaterThanOrEqual(0);
                    expect(value).toBeLessThan(1);
                });
            })
        );
    });

    test("'weightedPick' only picks an item with a positive weight (and nothing when there isn't one).", () => {
        const weight = fc.oneof(
            fc.double({ min: 0, noNaN: true }),
            fc.constantFrom(0, -1, Infinity, NaN, Number.MAX_VALUE)
        );

        fc.assert(
            fc.property(
                fc.array(weight, { maxLength: 8 }),
                seed,
                (weights, s) => {
                    // the items are the indexes, to know which weight it was picked with
                    const items = weights.map((_, index) => index);

                    for (const picked of [
                        weightedPick(items, weights),
                        seededRandom(s).weightedPick(items, weights),
                    ]) {
                        if (weights.some((value) => value > 0)) {
                            expect(weights[picked!]).toBeGreaterThan(0);
                        } else {
                            expect(picked).toBeUndefined();
                        }
                    }
                }
            )
        );
    });

    test("'pickN' picks 'n' different items (or all of them), and 'pickOne' one of them.", () => {
        fc.assert(
            fc.property(
                fc.array(fc.integer(), { maxLength: 10 }),
                fc.integer({ min: -1, max: 12 }),
                (values, n) => {
                    // the indexes, so they're all different
                    const items = values.map((_, index) => index);
                    const picked = pickN(items, n);

                    expect(picked.length).toBe(
                        Math.max(0, Math.min(n, items.length))
                    );
                    expect(new Set(picked).size).toBe(picked.length);
                    picked.forEach((item) => expect(items).toContain(item));

                    const one = pickOne(items);
                    if (items.length === 0) {
                        expect(one).toBeUndefined();
                    } else {
                        expect(items).toContain(one);
                    }
                }
            )
        );
    });
});
