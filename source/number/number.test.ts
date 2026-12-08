import { describe, test, expect, vi, afterEach } from "vitest";
import fc from "fast-check";
import {
    range,
    getRandomFloat,
    getRandomInt,
    getSeveralRandomInts,
    numberOfDigits,
    round,
    clamp,
    lerp,
    inverseLerp,
    mapRange,
} from "./number.js";

afterEach(() => {
    vi.restoreAllMocks();
});

describe("getRandomFloat", () => {
    test("with valid arguments.", () => {
        let ok;

        // inclusive limits
        let result = getRandomFloat(2, 2);
        expect(result).toBe(2);

        // a random value between the limits
        result = getRandomFloat(-4.44, 4.44);
        ok = result >= -4.44 && result <= 4.44;
        expect(ok).toBe(true);

        // zero in one of the range limits
        result = getRandomFloat(0, 4.123);
        ok = result >= 0 && result <= 4.123;

        expect(ok).toBe(true);
    });

    test("If 'min' is higher than 'max', then it will be set to the same value of 'max'.", () => {
        // will set min: 5, max: 5, so the result will always be that value
        const result = getRandomFloat(10, 5);
        expect(result).toBe(5);
    });
});

describe("getRandomInt", () => {
    test("with valid arguments.", () => {
        // inclusive limits
        let result = getRandomInt(4, 4);
        expect(result).toBe(4);

        // a value between -4 and 4
        result = getRandomInt(-4, 4);
        let within = result >= -4 && result <= 4;

        expect(within).toBe(true);

        // zero in one of the range limits
        result = getRandomInt(0, 2);
        within = result >= 0 && result <= 2;

        expect(within).toBe(true);
    });

    test("If 'min' is higher than 'max', then it will be set to the same value of 'max'.", () => {
        // will set min: 5, max: 5, so the result will always be that value
        const result = getRandomInt(10, 5);
        expect(result).toBe(5);
    });

    test("Only returns integers when the limits aren't integers (regression: 'getRandomInt(0.5, 2.5)' could return 0.5).", () => {
        const random = vi.spyOn(Math, "random");

        random.mockReturnValue(0);
        expect(getRandomInt(0.5, 2.5)).toBe(1);

        random.mockReturnValue(1 - 2 ** -53);
        expect(getRandomInt(0.5, 2.5)).toBe(2);

        // there's no integer in-between, so it's like 'min' being higher than 'max'
        expect(getRandomInt(0.2, 0.8)).toBe(0);
    });
});

describe("getSeveralRandomInts", () => {
    test("with valid arguments.", () => {
        let ok;
        let result = getSeveralRandomInts(1, 1, 1);

        // range of 1 with 1 random integer needed
        expect(result).toStrictEqual([1]);

        // a range of 2, with 2 required integers
        result = getSeveralRandomInts(1, 2, 2);
        const range = [1, 2];

        ok = true;

        if (result.length === range.length) {
            for (let a = 0; a < range.length; a++) {
                if (result.indexOf(range[a]) < 0) {
                    ok = false;
                    break;
                }
            }
        } else {
            ok = false;
        }

        expect(ok).toBe(true);

        // a range bigger than the number of required integers
        result = getSeveralRandomInts(-4, 4, 4);
        ok = true;

        if (result.length === 4) {
            for (let a = 0; a < result.length; a++) {
                const value = result[a];

                if (value < -4 || value > 4) {
                    ok = false;
                    break;
                }
            }
        } else {
            ok = false;
        }

        expect(ok).toBe(true);

        // a zero in the range limits
        result = getSeveralRandomInts(0, 0, 1);
        ok = result[0] === 0;

        expect(ok).toBe(true);
    });

    test("Should include at least once each possible value, if the 'howMany' is higher than the range.", () => {
        const result = getSeveralRandomInts(-5, 5, 20);

        expect(result.length).toBe(20);

        range(-5, 5).forEach((value) => {
            expect(result.includes(value)).toBeTruthy();
        });
    });

    test("If 'min' is higher than 'max', then it will be set to the same value of 'max'.", () => {
        // will set min: 5, max: 5, so the result will always be that value
        const result = getSeveralRandomInts(10, 5, 1);
        expect(result[0]).toBe(5);
    });

    test("Only returns integers when the limits aren't integers.", () => {
        const result = getSeveralRandomInts(0.5, 3.5, 3);
        expect(result.slice().sort()).toStrictEqual([1, 2, 3]);
    });

    test("Should always return one result at least, even if 'howMany' has a value of <1.", () => {
        const result = getSeveralRandomInts(5, 5, -10);
        expect(result[0]).toBe(5);
    });
});

describe("numberOfDigits", () => {
    test("with valid arguments.", () => {
        let result = numberOfDigits(4);
        expect(result).toBe(1);

        result = numberOfDigits(12);
        expect(result).toBe(2);

        result = numberOfDigits(-12);
        expect(result).toBe(2);

        result = numberOfDigits(12.11);
        expect(result).toBe(4);

        result = numberOfDigits(-12.34);
        expect(result).toBe(4);

        result = numberOfDigits(0.5);
        expect(result).toBe(2);
    });

    test("Counts the digits of very large/small numbers as written in full (regression: it counted the characters of '1e+21').", () => {
        expect(numberOfDigits(1e21)).toBe(22);
        expect(numberOfDigits(-1.5e21)).toBe(22);
        expect(numberOfDigits(1e-7)).toBe(8); // 0.0000001
        expect(numberOfDigits(-1.5e-7)).toBe(9); // -0.00000015
    });
});

describe("round", () => {
    test("with valid arguments.", () => {
        let result = round(4.22, 1);
        expect(result).toBe(4.2);

        result = round(4.25, 1);
        expect(result).toBe(4.3);

        result = round(-4.5, 0);
        expect(result).toBe(-5);
    });

    test("The minimum decimal case is 0.", () => {
        const result = round(2.123, -1);
        expect(result).toBe(2);
    });

    test("Rounds the number as it's written (regression: '1.005' was rounded down, since '1.005 * 100' is '100.49999999999999').", () => {
        expect(round(1.005, 2)).toBe(1.01);
        expect(round(8.345, 2)).toBe(8.35);
        expect(round(-1.005, 2)).toBe(-1.01);
    });

    test("Rounds a negative half away from zero, like a positive one (regression: it was rounded up, like 'Math.round' does, so '-1.005' was '-1').", () => {
        expect(round(-2.5, 0)).toBe(-3);
        expect(round(-8.345, 2)).toBe(-8.35);
        expect(round(-0.05, 1)).toBe(-0.1);
        // still towards the nearest one otherwise
        expect(round(-2.4, 0)).toBe(-2);
        expect(round(-2.6, 0)).toBe(-3);
    });

    test("Works with very large/small numbers, and non-finite ones.", () => {
        expect(round(1.234e-7, 9)).toBe(1.23e-7);
        expect(round(1.5e300, 2)).toBe(1.5e300);
        expect(round(1.5, 400)).toBe(1.5);
        expect(round(Infinity, 2)).toBe(Infinity);
        expect(round(NaN, 2)).toBeNaN();
        expect(round(1.25, NaN)).toBe(1.25);
    });

    test("Leaves a number without more decimals than 'dec' as it is (regression: a very large one changed in its last digit, and again when it was rounded again).", () => {
        expect(round(1.0387054418093183e35, 12)).toBe(1.0387054418093183e35);
        expect(round(-6.378617691229421e246, 1)).toBe(-6.378617691229421e246);
        expect(round(1234.5678901234567, 15)).toBe(1234.5678901234567);
    });

    test("The decimal case is a whole number.", () => {
        expect(round(2.567, 1.9)).toBe(2.6);
    });
});

describe("range", () => {
    test("Should create a list with the numbers in-between the given arguments.", () => {
        const result = range(0, 10);

        expect(result.length).toBe(11);
        result.map((value, index) => {
            expect(value).toBe(index);
        });
    });

    test("Should work with negative start number.", () => {
        const result = range(-5, 10);

        expect(result.length).toBe(16);
        result.map((value, index) => {
            expect(value).toBe(index - 5);
        });
    });

    test("The limits are inclusive, so we should always get something.", () => {
        const result = range(5, 5);

        expect(result.length).toBe(1);
        expect(result[0]).toBe(5);
    });

    test("Should return an empty list if 'start' is higher than 'end'.", () => {
        const result = range(10, 5);
        expect(result.length).toBe(0);
    });
});

describe("clamp", () => {
    test("Keeps the value within the range (inclusive).", () => {
        expect(clamp(5, 0, 10)).toBe(5);
        expect(clamp(-5, 0, 10)).toBe(0);
        expect(clamp(15, 0, 10)).toBe(10);
        expect(clamp(0, 0, 10)).toBe(0);
        expect(clamp(10, 0, 10)).toBe(10);
        expect(clamp(-Infinity, -1, 1)).toBe(-1);
    });

    test("When 'min' is higher than 'max', it's set to 'max'.", () => {
        expect(clamp(5, 10, 0)).toBe(0);
        expect(clamp(-5, 10, 0)).toBe(0);
    });

    test("A NaN value stays NaN.", () => {
        expect(clamp(NaN, 0, 10)).toBeNaN();
    });
});

describe("lerp", () => {
    test("The value at 't' of the way between the two.", () => {
        expect(lerp(0, 10, 0)).toBe(0);
        expect(lerp(0, 10, 0.5)).toBe(5);
        expect(lerp(0, 10, 1)).toBe(10);
        expect(lerp(10, 0, 0.25)).toBe(7.5);
        expect(lerp(-10, 10, 0.5)).toBe(0);
    });

    test("Goes past them outside of 0 to 1.", () => {
        expect(lerp(0, 10, 1.5)).toBe(15);
        expect(lerp(0, 10, -0.5)).toBe(-5);
    });

    test("Is exactly the 'start' and the 'end' at 0 and 1, on the same side of 0 and on both sides (where 'start + (end - start) * t' misses the 'end' when the difference gets rounded, like '45.599999999999994').", () => {
        expect(lerp(12.3, 45.6, 1)).toBe(45.6);
        expect(lerp(12.3, 45.6, 0)).toBe(12.3);
        expect(lerp(-3.3, 7.9, 1)).toBe(7.9);
        expect(lerp(-3.3, 7.9, 0)).toBe(-3.3);
        expect(lerp(-1e16, 1, 1)).toBe(1);
        expect(lerp(-1e16, 1, 0)).toBe(-1e16);
        expect(lerp(0.1, 0.7, 1)).toBe(0.7);
        expect(lerp(-45.6, -12.3, 1)).toBe(-12.3);
    });

    test("A value that doesn't change stays exactly the same (regression: 'lerp(123.4, 123.4, 0.2)' was '123.40000000000002').", () => {
        expect(lerp(123.4, 123.4, 0.2)).toBe(123.4);
        expect(lerp(-12.3, -12.3, 0.3)).toBe(-12.3);
        expect(lerp(0, 0, 0.5)).toBe(0);
    });

    test("Never steps backwards as 't' grows (regression: it went from '2.08' back to '2.0799999999999996').", () => {
        // from the double right before 0.9
        expect(lerp(0.1, 2.3, 0.9)).toBeGreaterThanOrEqual(
            lerp(0.1, 2.3, 0.8999999999999999)
        );

        // 't' values right next to each other, where the rounding shows (also from 1 to the double right after it)
        const steps = [
            ...[0.1, 0.3, 0.5, 0.7, 0.9, 1].map((t) => [t - 2 ** -53, t]),
            [1, 1 + 2 ** -52],
        ];
        // (with some where 'end - start' is rounded, like '45.6 - 12.3')
        const pairs = [
            [0.1, 2.3],
            [0.2, 0.1],
            [12.3, 45.6],
            [-3.3, 7.9],
            [45.6, -12.3],
            [100, 100.00000000000001],
            [0.1, 1000000.3],
            [-1000000.3, -0.1],
            [1000000.3, 0.1],
        ];

        for (const [start, end] of pairs) {
            for (const [tBefore, t] of steps) {
                const before = lerp(start, end, tBefore);
                const after = lerp(start, end, t);

                if (end > start) {
                    expect(after).toBeGreaterThanOrEqual(before);
                } else {
                    expect(after).toBeLessThanOrEqual(before);
                }
            }
        }
    });

    test("Stays between the 'start' and the 'end' (regression: 'lerp(100, 100.00000000000001, 0.021)' was '99.99999999999999').", () => {
        expect(lerp(100, 100.00000000000001, 0.021)).toBeGreaterThanOrEqual(
            100
        );
        expect(lerp(0.3, 0.1 + 0.2, 0.026)).toBeGreaterThanOrEqual(0.3);
        expect(lerp(100.00000000000001, 100, 0.059)).toBeLessThanOrEqual(
            100.00000000000001
        );
        expect(lerp(-100, -100.00000000000001, 0.021)).toBeLessThanOrEqual(
            -100
        );
    });

    test("A NaN argument gives NaN (also at the ends).", () => {
        for (const t of [0, 0.5, 1, NaN]) {
            expect(lerp(NaN, 5, t)).toBeNaN();
            expect(lerp(5, NaN, t)).toBeNaN();
            expect(lerp(-5, NaN, t)).toBeNaN();
            expect(lerp(NaN, NaN, t)).toBeNaN();
        }

        expect(lerp(1, 2, NaN)).toBeNaN();
        expect(lerp(2, 1, NaN)).toBeNaN();
        expect(lerp(-1, 2, NaN)).toBeNaN();
    });
});

describe("inverseLerp", () => {
    test("Where the value is between the two.", () => {
        expect(inverseLerp(0, 10, 5)).toBe(0.5);
        expect(inverseLerp(10, 20, 10)).toBe(0);
        expect(inverseLerp(10, 20, 20)).toBe(1);
        expect(inverseLerp(10, 0, 7.5)).toBe(0.25);
        expect(inverseLerp(0, 10, 15)).toBe(1.5);
    });

    test("Is 0 when the 'start' and 'end' are the same (instead of dividing by 0).", () => {
        expect(inverseLerp(5, 5, 5)).toBe(0);
        expect(inverseLerp(5, 5, 10)).toBe(0);
    });

    test("Is the opposite of 'lerp'.", () => {
        [0, 0.2, 0.5, 1, 1.3].forEach((t) => {
            expect(inverseLerp(3, 11, lerp(3, 11, t))).toBeCloseTo(t, 12);
        });
    });
});

describe("mapRange", () => {
    test("Maps the value from one range to the other.", () => {
        expect(mapRange(5, 0, 10, 0, 100)).toBe(50);
        expect(mapRange(0, -1, 1, 0, 255)).toBe(127.5);
        expect(mapRange(25, 0, 100, 1, 0)).toBe(0.75);
        expect(mapRange(15, 0, 10, 0, 100)).toBe(150);
    });

    test("Is the start of the other range when the first one is empty.", () => {
        expect(mapRange(3, 2, 2, 10, 20)).toBe(10);
    });

    test("Maps to exactly the value of the other range when it doesn't change (regression: like 'lerp', it moved by a rounding error).", () => {
        expect(mapRange(2, 0, 10, 123.4, 123.4)).toBe(123.4);
    });
});

describe("properties", () => {
    // any finite number, from the tiny to the huge ones
    const finite = fc.double({ noNaN: true, noDefaultInfinity: true });
    const coordinate = fc.double({ min: -1e6, max: 1e6, noNaN: true });

    test("'round' is at most half of the last decimal place away (from the number as it's written), and rounding again changes nothing.", () => {
        fc.assert(
            fc.property(
                finite,
                fc.integer({ min: 0, max: 15 }),
                (value, dec) => {
                    const rounded = round(value, dec);

                    // the number as it's written can be a bit off the stored one (like '1.005', which is stored as '1.00499999999999989...')
                    expect(Math.abs(rounded - value)).toBeLessThanOrEqual(
                        0.5 * 10 ** -dec + Math.abs(value) * Number.EPSILON
                    );
                    expect(round(rounded, dec) === rounded).toBe(true);
                }
            )
        );
    });

    test("'round' rounds a negative number like the positive one.", () => {
        const valueAndDec = fc.oneof(
            fc.tuple(finite, fc.integer({ min: 0, max: 15 })),
            // a half (like '1.005' with 2 decimals), which a random number hardly ever is
            fc
                .tuple(
                    fc.integer({ min: 0, max: 1e9 }),
                    fc.integer({ min: 0, max: 6 })
                )
                .map(([digits, dec]) => [Number(`${digits}5e-${dec + 1}`), dec])
        );

        fc.assert(
            fc.property(valueAndDec, ([value, dec]) => {
                expect(round(-value, dec) === -round(value, dec)).toBe(true);
            })
        );
    });

    test("'round' leaves at most 'dec' decimal places.", () => {
        fc.assert(
            fc.property(
                fc.double({ min: -1e20, max: 1e20, noNaN: true }),
                fc.integer({ min: 0, max: 15 }),
                (value, dec) => {
                    const rounded = round(value, dec);

                    expect(Number(rounded.toFixed(dec)) === rounded).toBe(true);
                }
            )
        );
    });

    test("'numberOfDigits' counts the digits of the number as it's written in full.", () => {
        // between 1e-6 and 1e21, 'toString()' writes the number in full (without an exponent)
        fc.assert(
            fc.property(
                fc.oneof(
                    fc.integer(),
                    fc.double({ min: 1e-6, max: 1e21, maxExcluded: true }),
                    fc.double({ min: -1e21, max: -1e-6, minExcluded: true })
                ),
                (value) => {
                    expect(numberOfDigits(value)).toBe(
                        String(Math.abs(value)).replace(".", "").length
                    );
                }
            )
        );

        // from 1e21 on they're all integers, with the digits of the 'BigInt'
        fc.assert(
            fc.property(
                fc.double({ min: 1e21, noNaN: true, noDefaultInfinity: true }),
                (value) => {
                    expect(numberOfDigits(value)).toBe(
                        BigInt(value).toString().length
                    );
                    expect(numberOfDigits(-value)).toBe(numberOfDigits(value));
                }
            )
        );
    });

    test("'getRandomInt' gives an integer between the limits (rounded inwards).", () => {
        const limit = fc.double({ min: -1e9, max: 1e9, noNaN: true });

        fc.assert(
            fc.property(limit, limit, (a, b) => {
                const [min, max] = a <= b ? [a, b] : [b, a];
                const lowest = Math.ceil(min);
                const highest = Math.floor(max);
                const value = getRandomInt(min, max);

                expect(Number.isInteger(value)).toBe(true);

                if (lowest <= highest) {
                    expect(value).toBeGreaterThanOrEqual(lowest);
                    expect(value).toBeLessThanOrEqual(highest);
                } else {
                    // no integer between them, like 0.2 and 0.8
                    expect(value === highest).toBe(true);
                }
            })
        );
    });

    test("'clamp' gives a value between 'min' and 'max' (the value itself when it's between them already).", () => {
        fc.assert(
            fc.property(finite, finite, finite, (value, a, b) => {
                const [min, max] = a <= b ? [a, b] : [b, a];
                const clamped = clamp(value, min, max);

                expect(clamped).toBeGreaterThanOrEqual(min);
                expect(clamped).toBeLessThanOrEqual(max);

                if (value >= min && value <= max) {
                    expect(clamped === value).toBe(true);
                }
            })
        );
    });

    test("'lerp' is exactly 'start' at 0 and 'end' at 1, and 'inverseLerp' takes it back.", () => {
        fc.assert(
            fc.property(finite, finite, (start, end) => {
                expect(lerp(start, end, 0) === start).toBe(true);
                expect(lerp(start, end, 1) === end).toBe(true);
            })
        );

        fc.assert(
            fc.property(
                coordinate,
                coordinate,
                fc.double({ min: 0, max: 1, noNaN: true }),
                (start, end, t) => {
                    fc.pre(Math.abs(end - start) >= 1);

                    expect(
                        inverseLerp(start, end, lerp(start, end, t))
                    ).toBeCloseTo(t, 6);
                }
            )
        );
    });

    test("'lerp' never steps backwards as 't' grows, and stays between 'start' and 'end' from 0 to 1.", () => {
        // with 't' values right next to each other as well, where the rounding shows
        const ts = fc
            .array(fc.double({ min: -1, max: 2, noNaN: true }), {
                minLength: 1,
            })
            .map((values) =>
                values
                    .flatMap((t) => [t - 2 ** -53, t, t + 2 ** -53])
                    .sort((a, b) => a - b)
            );

        fc.assert(
            fc.property(finite, finite, ts, (start, end, sorted) => {
                const values = sorted.map((t) => lerp(start, end, t));

                values.forEach((value, index) => {
                    const t = sorted[index];
                    const previous = values[index - 1];

                    // (compared, since two values past the largest number are both 'Infinity')
                    if (index > 0 && end > start) {
                        expect(value >= previous).toBe(true);
                    }
                    if (index > 0 && end < start) {
                        expect(value <= previous).toBe(true);
                    }
                    if (t >= 0 && t <= 1) {
                        expect(value).toBeGreaterThanOrEqual(
                            Math.min(start, end)
                        );
                        expect(value).toBeLessThanOrEqual(Math.max(start, end));
                    }
                });
            })
        );
    });

    test("'lerp' keeps a value that doesn't change exactly the same, and gives NaN for a NaN argument.", () => {
        fc.assert(
            fc.property(finite, finite, (value, t) => {
                expect(lerp(value, value, t) === value).toBe(true);
            })
        );

        fc.assert(
            fc.property(finite, finite, finite, (start, end, t) => {
                expect(lerp(NaN, end, t)).toBeNaN();
                expect(lerp(start, NaN, t)).toBeNaN();
                expect(lerp(start, end, NaN)).toBeNaN();
            })
        );
    });

    test("'mapRange' maps the ends of the first range to the ends of the second one exactly.", () => {
        fc.assert(
            fc.property(
                coordinate,
                coordinate,
                finite,
                finite,
                (fromStart, fromEnd, toStart, toEnd) => {
                    fc.pre(fromStart !== fromEnd);

                    expect(
                        mapRange(
                            fromStart,
                            fromStart,
                            fromEnd,
                            toStart,
                            toEnd
                        ) === toStart
                    ).toBe(true);
                    expect(
                        mapRange(
                            fromEnd,
                            fromStart,
                            fromEnd,
                            toStart,
                            toEnd
                        ) === toEnd
                    ).toBe(true);
                }
            )
        );
    });
});
