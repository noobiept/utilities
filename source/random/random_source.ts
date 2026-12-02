// ---------- Random helpers, from a given source of random numbers ---------- //
// Shared by the stand-alone helpers (with `Math.random`) and the seeded generator, so they behave the same way.
// Not re-exported from the entry point.

/**
 * A source of random numbers in the range [0, 1), like `Math.random` or a seeded generator.
 */
export type RandomSource = () => number;

/**
 * A random float number between `min` (inclusive) and `max` (exclusive).
 * If `min` is higher than `max`, then `min` is set to the same value as `max`.
 */
export function randomFloat(random: RandomSource, min: number, max: number) {
    if (min > max) {
        min = max;
    }

    return random() * (max - min) + min;
}

/**
 * A random integer number between `min` and `max` (inclusive).
 * Non-integer limits are rounded inwards (`min` up and `max` down), then if `min` is higher than `max`, it's set to the same value as `max`.
 */
export function randomInt(random: RandomSource, min: number, max: number) {
    [min, max] = integerLimits(min, max);

    return Math.floor(random() * (max - min + 1)) + min;
}

/**
 * The integer limits of a range: rounded inwards (so a float limit doesn't make it return floats), and with `min` set to `max` when it's higher.
 */
export function integerLimits(min: number, max: number): [number, number] {
    min = Math.ceil(min);
    max = Math.floor(max);

    if (min > max) {
        min = max;
    }

    return [min, max];
}

/**
 * Shuffles the array in place (Fisher-Yates), and returns it.
 */
export function shuffleWith<T>(random: RandomSource, array: T[]): T[] {
    let currentIndex = array.length;

    // while there's still elements to shuffle
    while (currentIndex !== 0) {
        // pick a remaining element
        const randomIndex = Math.floor(random() * currentIndex);
        currentIndex--;

        // swap it with the current element
        const temporaryValue = array[currentIndex];
        array[currentIndex] = array[randomIndex];
        array[randomIndex] = temporaryValue;
    }

    return array;
}

/**
 * A random element from the array, or `undefined` if the array is empty.
 */
export function pickOneWith<T>(
    random: RandomSource,
    array: readonly T[]
): T | undefined {
    if (array.length === 0) {
        return undefined;
    }

    return array[Math.floor(random() * array.length)];
}

/**
 * `n` random elements from the array, without replacement (see `pickN`).
 */
export function pickNWith<T>(
    random: RandomSource,
    array: readonly T[],
    n: number
): T[] {
    if (n < 1 || array.length === 0) {
        return [];
    }

    const copy = shuffleWith(random, array.slice());

    if (n >= copy.length) {
        return copy;
    }

    return copy.slice(0, n);
}

/**
 * A random item picked according to the given weights (see `weightedPick`).
 */
export function weightedPickWith<T>(
    random: RandomSource,
    items: readonly T[],
    weights: readonly number[]
): T | undefined {
    const length = Math.min(items.length, weights.length);

    // the largest weight ('NaN' and the negative weights count as 0, so they're never picked)
    let largest = 0;
    for (let i = 0; i < length; i++) {
        if (weights[i] > largest) {
            largest = weights[i];
        }
    }

    // there's nothing to pick from, or every weight is 0
    if (largest === 0) {
        return undefined;
    }

    // an infinite weight is infinitely more likely than any finite one, so it's a pick between the infinite ones (with the same chance each)
    if (largest === Infinity) {
        const infinite: number[] = [];
        for (let i = 0; i < length; i++) {
            if (weights[i] === Infinity) {
                infinite.push(i);
            }
        }

        return items[infinite[Math.floor(random() * infinite.length)]];
    }

    // very large weights can add up past the largest number ('Infinity'), then they're scaled down (the chances stay the same)
    let scale = 1;
    let total = sumOfWeights(weights, length, scale);

    if (total === Infinity) {
        scale = largest;
        total = sumOfWeights(weights, length, scale);
    }

    let roll = random() * total;
    let last = 0;

    for (let i = 0; i < length; i++) {
        if (weights[i] > 0) {
            last = i;
            roll -= weights[i] / scale;

            if (roll < 0) {
                return items[i];
            }
        }
    }

    // the rounding of the subtractions can leave a tiny bit of the roll (regression: it returned 'undefined'), that part belongs to the last item that can be picked
    return items[last];
}

/**
 * The sum of the positive weights, each divided by `scale`.
 */
function sumOfWeights(
    weights: readonly number[],
    length: number,
    scale: number
) {
    let total = 0;

    for (let i = 0; i < length; i++) {
        if (weights[i] > 0) {
            total += weights[i] / scale;
        }
    }

    return total;
}
