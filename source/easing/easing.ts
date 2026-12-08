/**
 * Takes the progress of an animation (from `0` to `1`) and returns the eased progress, which is also `0` at the start and `1` at the end (some go past them in between, like `backIn` or `elasticOut`).
 */
export type EasingFunction = (t: number) => number;

// the constants of the 'back' and 'elastic' functions (how far they overshoot, and how they oscillate)
const BACK = 1.70158;
const BACK_IN_OUT = BACK * 1.525;
const ELASTIC = (2 * Math.PI) / 3;
const ELASTIC_IN_OUT = (2 * Math.PI) / 4.5;

// the usual '(c + 1)t³ - ct²', written so it's exactly 0 at the start and 1 at the end
function back(t: number, c: number) {
    return t * t * t + c * t * t * (t - 1);
}

function bounceOut(t: number) {
    const n = 7.5625;
    const d = 2.75;

    if (t < 1 / d) {
        return n * t * t;
    } else if (t < 2 / d) {
        t -= 1.5 / d;
        return n * t * t + 0.75;
    } else if (t < 2.5 / d) {
        t -= 2.25 / d;
        return n * t * t + 0.9375;
    }

    t -= 2.625 / d;
    return n * t * t + 0.984375;
}

/**
 * Easing functions, to change the speed of an animation along the way (the usual set, see https://easings.net/ for how each one moves).
 * The `In` ones start slow, the `Out` ones end slow, and the `InOut` ones do both.
 *
 *     import { Easing, lerp } from '@drk4/utilities';
 *
 *     // the position at 'progress' (from 0 to 1) of the way, slowing down at the end
 *     const x = lerp( startX, endX, Easing.quadOut( progress ) );
 */
export const Easing = {
    linear: (t: number) => t,

    // with 'sin' instead of 'cos' at the end, since 'cos(π/2)' isn't exactly 0
    sineIn: (t: number) => 1 - Math.sin(((1 - t) * Math.PI) / 2),
    sineOut: (t: number) => Math.sin((t * Math.PI) / 2),
    sineInOut: (t: number) => (1 - Math.cos(Math.PI * t)) / 2,

    quadIn: (t: number) => t * t,
    quadOut: (t: number) => 1 - (1 - t) * (1 - t),
    quadInOut: (t: number) =>
        t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,

    cubicIn: (t: number) => t * t * t,
    cubicOut: (t: number) => 1 - Math.pow(1 - t, 3),
    cubicInOut: (t: number) =>
        t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,

    quartIn: (t: number) => Math.pow(t, 4),
    quartOut: (t: number) => 1 - Math.pow(1 - t, 4),
    quartInOut: (t: number) =>
        t < 0.5 ? 8 * Math.pow(t, 4) : 1 - Math.pow(-2 * t + 2, 4) / 2,

    quintIn: (t: number) => Math.pow(t, 5),
    quintOut: (t: number) => 1 - Math.pow(1 - t, 5),
    quintInOut: (t: number) =>
        t < 0.5 ? 16 * Math.pow(t, 5) : 1 - Math.pow(-2 * t + 2, 5) / 2,

    // exactly 0/1 at the ends, which the exponential only gets close to
    expoIn: (t: number) => (t === 0 ? 0 : Math.pow(2, 10 * t - 10)),
    expoOut: (t: number) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)),
    expoInOut: (t: number) => {
        if (t === 0 || t === 1) {
            return t;
        }

        return t < 0.5
            ? Math.pow(2, 20 * t - 10) / 2
            : (2 - Math.pow(2, -20 * t + 10)) / 2;
    },

    circIn: (t: number) => 1 - Math.sqrt(1 - t * t),
    circOut: (t: number) => Math.sqrt(1 - Math.pow(t - 1, 2)),
    circInOut: (t: number) =>
        t < 0.5
            ? (1 - Math.sqrt(1 - Math.pow(2 * t, 2))) / 2
            : (Math.sqrt(1 - Math.pow(-2 * t + 2, 2)) + 1) / 2,

    // goes a bit back before moving forward (or past the end, before coming back)
    backIn: (t: number) => back(t, BACK),
    backOut: (t: number) => 1 - back(1 - t, BACK),
    backInOut: (t: number) =>
        t < 0.5
            ? back(2 * t, BACK_IN_OUT) / 2
            : 1 - back(2 - 2 * t, BACK_IN_OUT) / 2,

    // oscillates like a spring
    elasticIn: (t: number) => {
        if (t === 0 || t === 1) {
            return t;
        }

        return -Math.pow(2, 10 * t - 10) * Math.sin((t * 10 - 10.75) * ELASTIC);
    },
    elasticOut: (t: number) => {
        if (t === 0 || t === 1) {
            return t;
        }

        return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ELASTIC) + 1;
    },
    elasticInOut: (t: number) => {
        if (t === 0 || t === 1) {
            return t;
        }

        const wave = Math.sin((20 * t - 11.125) * ELASTIC_IN_OUT);

        return t < 0.5
            ? -(Math.pow(2, 20 * t - 10) * wave) / 2
            : (Math.pow(2, -20 * t + 10) * wave) / 2 + 1;
    },

    // bounces like a ball that is dropped
    bounceIn: (t: number) => 1 - bounceOut(1 - t),
    bounceOut,
    bounceInOut: (t: number) =>
        t < 0.5
            ? (1 - bounceOut(1 - 2 * t)) / 2
            : (1 + bounceOut(2 * t - 1)) / 2,
} satisfies Record<string, EasingFunction>;

/**
 * The name of one of the `Easing` functions (like `"quadOut"`), to pick one by its name (from a setting, for example):
 *
 *     const ease: EasingFunction = Easing[name];
 */
export type EasingName = keyof typeof Easing;
