import { shuffleWith } from "../random/random_source.js";

/**
 * Shuffle an array (in place), and return it.
 */
export function shuffle<T>(array: T[]): T[] {
    return shuffleWith(Math.random, array);
}
