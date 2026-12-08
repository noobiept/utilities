import { describe, test, expect, expectTypeOf } from "vitest";
import { Easing, type EasingFunction, type EasingName } from "./easing.js";

const all = Object.entries(Easing) as [string, EasingFunction][];

// the families that have an 'In', 'Out', and 'InOut' function
const families = [
    "sine",
    "quad",
    "cubic",
    "quart",
    "quint",
    "expo",
    "circ",
    "back",
    "elastic",
    "bounce",
] as const;

const samples = Array.from({ length: 101 }, (_, index) => index / 100);

describe("Easing", () => {
    test("Has the 'In', 'Out', and 'InOut' function of every family, plus 'linear'.", () => {
        expect(Object.keys(Easing).sort()).toEqual(
            [
                "linear",
                ...families.flatMap((family) => [
                    `${family}In`,
                    `${family}Out`,
                    `${family}InOut`,
                ]),
            ].sort()
        );
    });

    test.each(all)(
        "'%s' is exactly 0 at the start, and 1 at the end.",
        (_, ease) => {
            expect(ease(0)).toBe(0);
            expect(ease(1)).toBe(1);
        }
    );

    test.each(families)("'%sOut' is the mirror of '%sIn'.", (family) => {
        const easeIn = Easing[`${family}In`];
        const easeOut = Easing[`${family}Out`];

        samples.forEach((t) => {
            expect(easeOut(t)).toBeCloseTo(1 - easeIn(1 - t), 12);
        });
    });

    test.each(families)(
        "'%sInOut' is symmetric, and halfway at the middle.",
        (family) => {
            const ease = Easing[`${family}InOut`];

            expect(ease(0.5)).toBeCloseTo(0.5, 12);
            samples.forEach((t) => {
                expect(ease(t)).toBeCloseTo(1 - ease(1 - t), 12);
            });
        }
    );

    test.each(families)(
        "'%sInOut' is '%sIn' for the first half, at twice the speed.",
        (family) => {
            const easeIn = Easing[`${family}In`];
            const easeInOut = Easing[`${family}InOut`];

            // not for 'back' and 'elastic', whose 'InOut' overshoots/oscillates with other constants
            if (family === "back" || family === "elastic") {
                return;
            }

            samples
                .filter((t) => t < 0.5)
                .forEach((t) => {
                    expect(easeInOut(t)).toBeCloseTo(easeIn(2 * t) / 2, 12);
                });
        }
    );

    test("Some known values.", () => {
        expect(Easing.linear(0.3)).toBe(0.3);
        expect(Easing.quadIn(0.5)).toBe(0.25);
        expect(Easing.cubicIn(0.5)).toBe(0.125);
        expect(Easing.quartIn(0.5)).toBe(0.0625);
        expect(Easing.quintIn(0.5)).toBe(0.03125);
        expect(Easing.sineOut(1 / 3)).toBeCloseTo(0.5, 12);
        expect(Easing.expoIn(0.5)).toBeCloseTo(1 / 32, 12);
        expect(Easing.circOut(0.5)).toBeCloseTo(Math.sqrt(0.75), 12);
        expect(Easing.bounceOut(1 / 2.75)).toBeCloseTo(1, 12); // the first time it reaches the ground
    });

    test("'back' goes back before moving forward, and 'elastic' and 'back' go past the end.", () => {
        expect(Math.min(...samples.map(Easing.backIn))).toBeLessThan(-0.09);
        expect(Math.max(...samples.map(Easing.backOut))).toBeGreaterThan(1.09);
        expect(Math.max(...samples.map(Easing.elasticOut))).toBeGreaterThan(
            1.3
        );
        expect(Math.min(...samples.map(Easing.backInOut))).toBeLessThan(0);
    });

    test("The other ones stay between 0 and 1, and only move forward.", () => {
        const steady = all.filter(
            ([name]) => !/^(back|elastic|bounce)/.test(name)
        );

        steady.forEach(([, ease]) => {
            samples.slice(1).forEach((t, index) => {
                expect(ease(t)).toBeGreaterThanOrEqual(ease(samples[index]));
                expect(ease(t)).toBeLessThanOrEqual(1);
            });
        });

        // 'bounce' goes back down between the bounces, but stays between 0 and 1
        (["bounceIn", "bounceOut", "bounceInOut"] as const).forEach((name) => {
            const values = samples.map(Easing[name]);

            expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
            expect(Math.max(...values)).toBeLessThanOrEqual(1 + 1e-12);
        });
    });

    test("The functions are 'EasingFunction's, picked by their 'EasingName'.", () => {
        const pick = (name: EasingName): EasingFunction => Easing[name];

        expect(pick("quadOut")).toBe(Easing.quadOut);
        expectTypeOf<EasingName>().toEqualTypeOf<keyof typeof Easing>();
        expectTypeOf<"quadOut">().toExtend<EasingName>();

        // @ts-expect-error not one of the names
        pick("quadraticOut");
    });
});
