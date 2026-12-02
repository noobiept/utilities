/**
 * Numeric code of each mouse button (the `MouseEvent.button` values).
 */
// an object instead of an 'enum', which compiles to code that a bundler can't leave out when it's not used
export const MouseButton = {
    left: 0,
    middle: 1,
    right: 2,
    back: 3,
    forward: 4,
} as const;

export type MouseButton = (typeof MouseButton)[keyof typeof MouseButton];
