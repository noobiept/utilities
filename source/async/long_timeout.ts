// Not re-exported from the entry point (used by the async helpers, 'Timeout', 'Timer', and 'announce').

// `setTimeout` runs a longer delay (about 24.8 days) after just 1ms (and `setInterval` every 1ms)
export const MAX_DELAY = 2 ** 31 - 1;

/**
 * Like `setTimeout`, but it also works with delays longer than `MAX_DELAY` (an `Infinity` delay never runs).
 * Returns a function that cancels it.
 */
export function longTimeout(callback: () => void, ms: number): () => void {
    let id: ReturnType<typeof setTimeout> | undefined;

    const schedule = (remaining: number) => {
        if (remaining === Infinity) {
            return;
        }

        if (remaining > MAX_DELAY) {
            id = setTimeout(() => schedule(remaining - MAX_DELAY), MAX_DELAY);
        } else {
            id = setTimeout(callback, remaining);
        }
    };
    schedule(ms);

    return () => clearTimeout(id);
}
