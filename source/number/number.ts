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
 * A half is rounded away from zero, the same for a negative number (`round(2.5, 0)` is `3`, and `round(-2.5, 0)` is `-3`, where `Math.round` gives `-2`).
 */
export function round(num: number, dec: number) {
    dec = dec < 0 ? 0 : Math.floor(dec);

    // nothing to round: an integer (which every very large number is), or a number with fewer decimals (shifting the point back and forth could still change its last digit, regression: '1.0387054418093183e+35' changed, and rounding it again changed it again)
    if (decimalPlaces(num) <= dec) {
        return num;
    }

    // moves the point in the number's string instead of multiplying by a power of 10, which isn't exact (regression: '1.005 * 100' is '100.49999999999999', so it rounded down to '1')
    const shifted = shiftPoint(num, dec);

    // a 'NaN' decimal case
    if (!isFinite(shifted)) {
        return num;
    }

    // 'Math.round' rounds a negative half up, towards zero (regression: '-1.005' was '-1', while '1.005' was '1.01')
    const rounded = Math.sign(shifted) * Math.round(Math.abs(shifted));

    return shiftPoint(rounded, -dec);
}

/**
 * How many decimal places the number has as it's written in full (`1.5e-7` has 8, and `1e21` none).
 */
function decimalPlaces(value: number) {
    const [mantissa, exponent = "0"] = value.toString().split("e");
    const decimals = mantissa.split(".")[1] ?? "";

    return Math.max(decimals.length - Number(exponent), 0);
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

/**
 * Limits the value to the range between `min` and `max` (inclusive).
 * If `min` is higher than `max`, then `min` is set to the same value as `max` (like in `getRandomFloat`).
 */
export function clamp(value: number, min: number, max: number) {
    if (min > max) {
        min = max;
    }

    return Math.min(Math.max(value, min), max);
}

/**
 * Linear interpolation: the value at `t` of the way from `start` to `end` (`0` is `start`, `1` is `end`, and `0.5` halfway between them).
 * A `t` outside of the 0 to 1 range goes past them, use `clamp` to keep it within.
 *
 * With an easing function, the value moves at a changing speed: `lerp(start, end, Easing.quadOut(t))`.
 *
 * It has no rounding errors where they would show (it's the algorithm of C++'s `std::lerp`):
 *
 * - it's exactly `start` at `0`, and `end` at `1`
 * - a value that doesn't change stays exactly the same (`lerp(123.4, 123.4, t)` is `123.4`)
 * - it never steps backwards as `t` grows
 * - from `0` to `1`, it stays between `start` and `end`
 *
 * With a `NaN` argument, it's `NaN`.
 */
export function lerp(start: number, end: number, t: number) {
    // 'start' and 'end' on each side of 0 (or at it): each product only moves one way as 't' grows, and one of them is 0 at the ends
    if ((start <= 0 && end >= 0) || (start >= 0 && end <= 0)) {
        return t * end + (1 - t) * start;
    }

    // exactly the 'end' (a NaN 'start' stays NaN, like at any other 't')
    if (t === 1) {
        return Number.isNaN(start) ? start : end;
    }

    // exactly the 'start' when they're the same, and at 0 ('(1 - t) * start + t * end' isn't, regression: 'lerp(123.4, 123.4, 0.2)' was '123.40000000000002')
    // it can't pass the 'end' before 1 (or stay short of it past 1), which would step backwards at 1: 'end - start' is rounded by at most half a step, and any 't' other than 1 moves the product further than that
    // (C++'s 'std::lerp' still clamps it to the 'end', for the rounding modes that JavaScript doesn't have, like rounding up)
    return start + t * (end - start);
}

/**
 * Where the value is between `start` and `end` (`0` at `start`, `1` at `end`), the opposite of `lerp`.
 * Returns `0` when `start` and `end` are the same.
 */
export function inverseLerp(start: number, end: number, value: number) {
    if (start === end) {
        return 0;
    }

    return (value - start) / (end - start);
}

/**
 * Maps the value from one range to another (`mapRange(5, 0, 10, 0, 100)` is `50`).
 * A value outside of the first range is mapped past the second one, use `clamp` to keep it within.
 */
export function mapRange(
    value: number,
    fromStart: number,
    fromEnd: number,
    toStart: number,
    toEnd: number
) {
    return lerp(toStart, toEnd, inverseLerp(fromStart, fromEnd, value));
}
