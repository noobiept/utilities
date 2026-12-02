import {
    integerLimits,
    randomFloat,
    randomInt,
} from "../random/random_source.js";

// ---------- Number Utilities ---------- //

/**
 * Returns a random float number between `min` (inclusive) and `max` (exclusive).
 * If `min` is higher than `max`, then `min` is set to the same value as `max`.
 */
export function getRandomFloat(min: number, max: number) {
    return randomFloat(Math.random, min, max);
}

/**
 * Returns a random integer number between `min` and `max` (inclusive).
 * Non-integer limits are rounded inwards (`min` up and `max` down), then if `min` is higher than `max`, it's set to the same value as `max`.
 */
export function getRandomInt(min: number, max: number) {
    return randomInt(Math.random, min, max);
}

/**
 * Returns several different random integers, in the range between `min` and `max` (inclusive).
 * Once every integer in the range was picked, they can be picked again (when `howMany` is higher than the number of integers in the range).
 * The limits work the same way as in `getRandomInt`.
 */
export function getSeveralRandomInts(
    min: number,
    max: number,
    howMany: number
): number[] {
    [min, max] = integerLimits(min, max);

    if (howMany < 1) {
        howMany = 1;
    }

    const picked = [];
    let count = 0;
    let notPickedYet = range(min, max);

    while (count < howMany) {
        const randomPosition = getRandomInt(0, notPickedYet.length - 1);
        const selected = notPickedYet.splice(randomPosition, 1)[0];

        picked.push(selected);
        count++;

        // we've picked all the available numbers, so reset the 'not picked' list so we can keep selecting numbers until we reach the 'howMany' value
        if (notPickedYet.length === 0) {
            notPickedYet = range(min, max);
        }
    }

    return picked;
}

/**
 * Returns the number of digits in a number (as it's written in full, so `1e21` has 22 digits and `1e-7`, which is `0.0000001`, has 8).
 * It doesn't consider the minus signal, nor the dot (in floats) as a digit.
 */
export function numberOfDigits(theNumber: number) {
    // a very large or small number is converted to a string in the exponential notation (like '1.5e+21' or '1e-7')
    const [mantissa, exponent = "0"] = Math.abs(theNumber)
        .toString()
        .split("e");
    const [integerPart, decimalPart = ""] = mantissa.split(".");
    const power = Number(exponent);

    // the point moves to the right, the decimal digits become integer digits, and the rest are zeros
    if (power >= 0) {
        return integerPart.length + Math.max(power, decimalPart.length);
    }

    // the point moves to the left, which adds the leading zeros (one before the point, and the others after it)
    return -power + integerPart.length + decimalPart.length;
}

/**
 * Rounds a number to a specified decimal case (a whole number, `0` or more).
 */
export function round(num: number, dec: number) {
    dec = dec < 0 ? 0 : Math.floor(dec);

    // moves the point in the number's string instead of multiplying by a power of 10, which isn't exact (regression: '1.005 * 100' is '100.49999999999999', so it rounded down to '1')
    const shifted = shiftPoint(num, dec);

    // 'Infinity'/'NaN', or so many decimal cases that the number has nothing to round
    if (!isFinite(shifted)) {
        return num;
    }

    return shiftPoint(Math.round(shifted), -dec);
}

/**
 * Multiplies the number by `10^places`, without a rounding error.
 */
function shiftPoint(value: number, places: number) {
    const [mantissa, exponent = "0"] = value.toString().split("e");

    return Number(`${mantissa}e${Number(exponent) + places}`);
}

/**
 * Create an array with all the numbers in-between the 'start' and 'end' (inclusive).
 */
export function range(start: number, end: number) {
    const list = [];

    for (let a = start; a <= end; a++) {
        list.push(a);
    }

    return list;
}
