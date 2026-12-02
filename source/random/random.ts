import {
    pickNWith,
    pickOneWith,
    randomFloat,
    randomInt,
    shuffleWith,
    weightedPickWith,
} from "./random_source.js";

// ---------- Random Utilities ---------- //

/**
 * Returns a random element from the given array, or `undefined` if the array is empty.
 */
export function pickOne<T>(array: readonly T[]): T | undefined {
    return pickOneWith(Math.random, array);
}

/**
 * Returns `n` random elements from the array, without replacement.
 * If `n` is greater than the array length, all elements are returned in random order.
 * If `n` is less than 1, an empty array is returned.
 */
export function pickN<T>(array: readonly T[], n: number): T[] {
    return pickNWith(Math.random, array, n);
}

/**
 * Returns a random item picked according to the given weights.
 * `items` and `weights` are matched by index — higher weight means more likely.
 *
 * Negative (and `NaN`) weights are treated as 0. An `Infinity` weight wins over the finite ones (the pick is between the items with an `Infinity` weight).
 * If the lengths differ, the shorter one wins.
 * Returns `undefined` if there's nothing to pick from or the total weight is 0.
 */
export function weightedPick<T>(
    items: readonly T[],
    weights: readonly number[]
): T | undefined {
    return weightedPickWith(Math.random, items, weights);
}

/**
 * Seeded random number generator, returns an object with the same shape as the
 * stand-alone helpers but with reproducible output for a given `seed`.
 *
 * Uses mulberry32 internally — fast, small, and good enough for games, tests, and
 * procedural generation. Not suitable for cryptography.
 * The seed is used as a 32-bit unsigned integer (a fraction is dropped).
 *
 * Its state is a number (`getState()`), which can be saved (in a save game, or to replay something) and restored later with `setState()`, then it continues with the same numbers.
 * It can also be the seed of another generator, which continues with the same numbers as well (`seededRandom(random.getState())`).
 */
export function seededRandom(seed: number) {
    const generator = mulberry32(seed);
    const next = generator.next;

    return {
        next,
        float: (min: number, max: number) => randomFloat(next, min, max),
        int: (min: number, max: number) => randomInt(next, min, max),
        pickOne: <T>(array: readonly T[]) => pickOneWith(next, array),
        pickN: <T>(array: readonly T[], n: number) => pickNWith(next, array, n),
        weightedPick: <T>(items: readonly T[], weights: readonly number[]) =>
            weightedPickWith(next, items, weights),
        shuffle: <T>(array: T[]) => shuffleWith(next, array),
        /** The current state (a 32-bit unsigned integer). */
        getState: generator.getState,
        /** Continue from a state that `getState()` returned (used as a 32-bit unsigned integer, like the seed). */
        setState: generator.setState,
    };
}

export type SeededRandom = ReturnType<typeof seededRandom>;

// mulberry32 — public-domain seeded PRNG, ~10 lines, returns floats in [0, 1).
// Its whole state is the number 'a', which is also the seed.
function mulberry32(seed: number) {
    let a = seed >>> 0;

    return {
        next() {
            a |= 0;
            a = (a + 0x6d2b79f5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        },
        getState: () => a >>> 0,
        setState: (state: number) => {
            a = state >>> 0;
        },
    };
}
